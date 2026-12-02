import cron from "node-cron";
import { db } from "@/lib/db";
import {
  getActiveSmtpConfig,
  isSmtpConfigured,
  sendViaSmtp,
} from "@/lib/email";
import { getPlatformSettings } from "@/lib/platform-settings";
import {
  collectBriefingData,
  isBriefingType,
  periodKeyFor,
  type BriefingType,
} from "@/lib/briefing-data";
import { generateNarrative } from "@/lib/briefing-ai";
import { buildBriefingEmail } from "@/lib/briefing-email";

/**
 * Scheduler of the AI briefings (heure de Dakar, GMT+0).
 *
 * Destinataires (clarification du cahier des charges) : les briefings sont
 * reçus UNIQUEMENT par les SuperAdmins actifs + l'email supplémentaire
 * renseigné dans Paramètres > Emails & notifications. Les comptes Admin ne
 * reçoivent PAS les briefings — ils reçoivent les autres notifications
 * (inscriptions, paiements, messagerie) via sendAdminAlert / sendEmail.
 *
 *  - 09:00 chaque jour  → daily-morning (couvre la nuit : hier 19:00 → 09:00)
 *  - 19:00 chaque jour  → daily-evening (couvre la journée : 09:00 → 19:00)
 *  - vendredi 19:00     → weekly (7 derniers jours glissants)
 *  - dernier jour du mois 19:00 → monthly (du 1er du mois → maintenant)
 *
 * Anti-doublon: the unique (type, periodKey) couple in the BriefingLog table
 * guarantees a server restart / redeploy never sends the same briefing twice.
 */

const TZ = "Africa/Dakar";

/**
 * Briefing recipients: every active SuperAdmin + the supplementary email
 * configured in Paramètres > Emails & notifications (notifications.
 * alertRecipient). Admin accounts are deliberately EXCLUDED — briefings are
 * reserved for the superadministration.
 */
async function briefingRecipients(): Promise<string[]> {
  const supers = await db.user.findMany({
    where: { role: "SuperAdmin", isActive: true },
    select: { email: true },
    orderBy: { createdAt: "asc" },
  });
  const list = supers.map((s) => s.email.toLowerCase());
  try {
    const settings = await getPlatformSettings();
    const extra = settings.notifications.alertRecipient.trim().toLowerCase();
    if (extra && extra.includes("@")) list.push(extra);
  } catch {
    // Settings unavailable: keep SuperAdmin-only recipients.
  }
  return Array.from(new Set(list));
}

export interface RunBriefingResult {
  ok: boolean;
  skipped?: "already-sent" | "no-recipients" | "no-smtp";
  periodKey?: string;
  recipients?: string[];
  error?: string;
}

/**
 * Build + send one briefing. `force` bypasses the dedup guard (manual
 * re-send from the test API) — the BriefingLog row is then updated.
 */
export async function runBriefing(
  type: BriefingType,
  opts: { force?: boolean } = {}
): Promise<RunBriefingResult> {
  const now = new Date();
  const periodKey = periodKeyFor(type, now);

  // ─── Dedup guard: only a SUCCESSFULLY SENT briefing blocks a re-send.
  // A Failed row (no SMTP, transient error…) allows an automatic retry —
  // the existing row is then updated instead of duplicated.
  if (!opts.force) {
    const existing = await db.briefingLog.findUnique({
      where: { type_periodKey: { type, periodKey } },
      select: { status: true },
    });
    if (existing?.status === "Sent") {
      return { ok: true, skipped: "already-sent", periodKey };
    }
  }

  // ─── Recipients: SuperAdmins + email supplémentaire (paramètres email) ────
  const recipients = await briefingRecipients();
  if (recipients.length === 0) {
    await recordBriefingLog(type, periodKey, {
      status: "Failed",
      error:
        "Aucun SuperAdmin actif ni email supplémentaire configuré — briefing non envoyé.",
      recipients: "",
    });
    return {
      ok: false,
      skipped: "no-recipients",
      periodKey,
      error: "Aucun SuperAdmin actif ni email supplémentaire configuré.",
    };
  }

  const cfg = await getActiveSmtpConfig();
  if (!isSmtpConfigured(cfg)) {
    // No SMTP configured: record the failure (retry stays possible once the
    // SuperAdmin configures Paramètres > Serveur SMTP).
    await recordBriefingLog(type, periodKey, {
      status: "Failed",
      error: "SMTP non configuré (Paramètres > Serveur SMTP).",
      recipients: recipients.join(", "),
    });
    return { ok: false, skipped: "no-smtp", periodKey, error: "SMTP non configuré." };
  }

  // ─── Collect + AI + build ─────────────────────────────────────────────────
  try {
    const data = await collectBriefingData(type, now);
    const narrative = await generateNarrative(data);
    const email = buildBriefingEmail(data, narrative);

    // Send to every recipient (superadmins + email supplémentaire); each
    // attempt is recorded in EmailLog.
    let lastError: string | undefined;
    let anyOk = false;
    for (const to of recipients) {
      const result = await sendViaSmtp(cfg, {
        to,
        subject: email.subject,
        text: email.text,
        html: email.html,
      });
      await db.emailLog
        .create({
          data: {
            toEmail: to,
            subject: email.subject,
            body: email.text,
            template: "briefing",
            status: result.ok ? "Sent" : "Failed",
            provider: "smtp",
            error: result.error ?? null,
          },
        })
        .catch(() => {});
      if (result.ok) anyOk = true;
      else lastError = result.error;
    }

    // ─── Record the run (create, or update when a Failed row already exists) ─
    const logData = {
      status: anyOk ? "Sent" : "Failed",
      error: anyOk ? lastError ?? null : lastError ?? "Échec d'envoi SMTP.",
      recipients: recipients.join(", "),
    };
    await recordBriefingLog(type, periodKey, logData);

    return { ok: anyOk, periodKey, recipients, error: anyOk ? undefined : lastError };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erreur inconnue.";
    await recordBriefingLog(type, periodKey, {
      status: "Failed",
      error: message.slice(0, 500),
      recipients: recipients.join(", "),
    });
    return { ok: false, periodKey, recipients, error: message };
  }
}

/**
 * Create the BriefingLog row; if the (type, periodKey) row already exists
 * (earlier Failed run, race, forced re-send), update it in place.
 */
async function recordBriefingLog(
  type: BriefingType,
  periodKey: string,
  data: { status: string; error: string | null; recipients: string }
): Promise<void> {
  try {
    await db.briefingLog.create({ data: { type, periodKey, ...data } });
  } catch {
    await db.briefingLog
      .update({ where: { type_periodKey: { type, periodKey } }, data })
      .catch(() => {});
  }
}

function isLastDayOfMonth(now: Date): boolean {
  const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000);
  return tomorrow.getUTCDate() === 1;
}

/** In-memory guard (dev hot-reload / duplicate instrumentation calls). */
const g = globalThis as unknown as { __coorizonBriefingScheduler?: boolean };

export function startBriefingScheduler(): void {
  if (g.__coorizonBriefingScheduler) return;
  g.__coorizonBriefingScheduler = true;

  // Briefing du matin — 09:00 chaque jour
  cron.schedule(
    "0 9 * * *",
    () => {
      void runBriefing("daily-morning").catch((e) =>
        console.error("[briefing] daily-morning failed:", e)
      );
    },
    { timezone: TZ }
  );

  // Briefing du soir — 19:00 chaque jour
  cron.schedule(
    "0 19 * * *",
    () => {
      void runBriefing("daily-evening").catch((e) =>
        console.error("[briefing] daily-evening failed:", e)
      );
    },
    { timezone: TZ }
  );

  // Bilan hebdomadaire — vendredi 19:00
  cron.schedule(
    "0 19 * * 5",
    () => {
      void runBriefing("weekly").catch((e) =>
        console.error("[briefing] weekly failed:", e)
      );
    },
    { timezone: TZ }
  );

  // Bilan mensuel — dernier jour du mois à 19:00 (cron 28-31 + garde "demain = 1er")
  cron.schedule(
    "0 19 28-31 * *",
    () => {
      if (!isLastDayOfMonth(new Date())) return;
      void runBriefing("monthly").catch((e) =>
        console.error("[briefing] monthly failed:", e)
      );
    },
    { timezone: TZ }
  );

  console.log("[briefing] Scheduler démarré (Dakar) : 09:00 · 19:00 · vendredi 19:00 · dernier jour du mois 19:00");
}
