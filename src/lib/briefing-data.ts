import { db } from "@/lib/db";
import { getOrCreateForfaitService } from "@/lib/forfait";

/**
 * Data collection for the scheduled AI briefings (SuperAdmin only).
 *
 * Briefing types & windows (heure de Dakar, GMT+0) :
 *  - daily-morning : couvre la nuit            [hier 19:00 → aujourd'hui 09:00)
 *  - daily-evening : couvre la journée         [aujourd'hui 09:00 → 19:00)
 *  - weekly        : 7 derniers jours glissants [maintenant-7j → maintenant)
 *  - monthly       : du 1er du mois → maintenant (envoyé le dernier jour à 19h)
 *
 * « Inscription non payée » compte les DEUX cas ensemble :
 *  (a) candidat actif sans AUCUN paiement réglé (status Paid) —
 *      y compris sans demande de paiement,
 *  (b) candidat avec une demande de paiement en attente (Wave / RDV espèces).
 */

export type BriefingType =
  | "daily-morning"
  | "daily-evening"
  | "weekly"
  | "monthly";

export const BRIEFING_TYPES: BriefingType[] = [
  "daily-morning",
  "daily-evening",
  "weekly",
  "monthly",
];

export function isBriefingType(v: unknown): v is BriefingType {
  return typeof v === "string" && (BRIEFING_TYPES as string[]).includes(v);
}

export const BRIEFING_LABELS: Record<BriefingType, string> = {
  "daily-morning": "Briefing du matin",
  "daily-evening": "Briefing du soir",
  weekly: "Bilan hebdomadaire",
  monthly: "Bilan mensuel",
};

// ─── Shapes ────────────────────────────────────────────────────────────────

export interface PersonRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  department: string | null;
  profession: string | null;
  /** ISO date */
  createdAt: string;
  /** "no-payment" (aucune demande) | "pending" (demande en attente) */
  paymentState: "no-payment" | "pending";
  /** Provider of the pending payment, if any ("wave" | "cash"). */
  provider?: string | null;
  /** ISO date of the pending cash appointment, if any. */
  scheduledAt?: string | null;
  /** Montant attendu de ce candidat (demande en attente ou forfait courant). */
  amountDue: number;
  currency: string;
  daysWaiting: number;
}

export interface PaymentRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  amount: number;
  currency: string;
  provider: string | null;
  /** ISO date */
  paidAt: string;
}

export interface CashAppointmentRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  amount: number;
  currency: string;
  /** ISO date */
  scheduledAt: string;
}

export interface PeriodSummary {
  newCandidates: number;
  paidCount: number;
  paidTotal: number;
  paidCurrency: string;
}

export interface CountRow {
  label: string;
  count: number;
}

export interface BriefingData {
  type: BriefingType;
  typeLabel: string;
  periodLabel: string;
  /** ISO dates of the covered window */
  from: string;
  to: string;
  generatedAt: string;

  newCandidatesCount: number;
  newCandidates: PersonRow[];

  paidCount: number;
  paidTotal: number;
  paidCurrency: string;
  paidByProvider: CountRow[];
  paidPayments: PaymentRow[];

  unpaidCount: number;
  unpaidNoPaymentCount: number;
  unpaidPendingCount: number;
  unpaidTotalDue: number;
  unpaidCurrency: string;
  /** Oldest first — the actionable list (limited in the email). */
  unpaidOldest: PersonRow[];

  cashAppointments: CashAppointmentRow[];
  cashAppointmentsLabel: string;

  previousPeriod?: PeriodSummary;
  topDepartments?: CountRow[];
  topProfessions?: CountRow[];
  byItalianLevel?: CountRow[];
  applicationsByStatus?: CountRow[];
  totalCandidates?: number;
  candidatesWithAccess?: number;
}

// ─── Window helpers (Dakar = UTC+0 ⇒ UTC math matches local wall clock) ────

function atUtc(d: Date, hours: number, minutes = 0): Date {
  const x = new Date(d);
  x.setUTCHours(hours, minutes, 0, 0);
  return x;
}

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function isoWeekKey(d: Date): string {
  const x = new Date(d);
  // ISO week: Thursday-based
  const target = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()));
  const dayNum = (target.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  target.setUTCDate(target.getUTCDate() - dayNum + 3); // Thursday of this week
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week =
    1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function periodKeyFor(type: BriefingType, now: Date): string {
  switch (type) {
    case "daily-morning":
      return `${dayKey(now)}-morning`;
    case "daily-evening":
      return `${dayKey(now)}-evening`;
    case "weekly":
      return isoWeekKey(now);
    case "monthly":
      return dayKey(now).slice(0, 7);
  }
}

interface Window {
  from: Date;
  to: Date;
}

export function windowFor(type: BriefingType, now: Date = new Date()): Window {
  switch (type) {
    case "daily-morning": {
      // [hier 19:00 → aujourd'hui 09:00)
      const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);
      return { from: atUtc(yesterday, 19), to: atUtc(now, 9) };
    }
    case "daily-evening": {
      // [aujourd'hui 09:00 → 19:00)
      return { from: atUtc(now, 9), to: atUtc(now, 19) };
    }
    case "weekly": {
      // 7 derniers jours glissants
      return {
        from: new Date(now.getTime() - 7 * 24 * 3600 * 1000),
        to: now,
      };
    }
    case "monthly": {
      // du 1er du mois 00:00 → maintenant
      const start = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)
      );
      return { from: start, to: now };
    }
  }
}

/** Human-readable period label in French. */
export function periodLabelFor(type: BriefingType, w: Window): string {
  const dateFmt = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const timeFmt = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
  switch (type) {
    case "daily-morning":
      return `Nuit du ${dateFmt.format(w.from)} (${timeFmt.format(
        w.from
      )} Dakar) → ce matin à ${timeFmt.format(w.to)} (Dakar)`;
    case "daily-evening":
      return `Journée du ${dateFmt.format(w.from)} de ${timeFmt.format(
        w.from
      )} à ${timeFmt.format(w.to)} (Dakar)`;
    case "weekly":
      return `7 derniers jours glissants : du ${dateFmt.format(
        w.from
      )} à ${timeFmt.format(w.from)} au ${dateFmt.format(w.to)} à ${timeFmt.format(
        w.to
      )} (Dakar)`;
    case "monthly": {
      const monthFmt = new Intl.DateTimeFormat("fr-FR", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
      return `Mois écoulé : ${monthFmt.format(w.from)} (du ${dateFmt.format(
        w.from
      )} au ${dateFmt.format(w.to)} — Dakar)`;
    }
  }
}

// ─── Aggregation helpers ───────────────────────────────────────────────────

function fullName(u: { firstName: string | null; lastName: string | null }): string {
  return `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || "(sans nom)";
}

function topCounts(items: Array<string | null | undefined>, limit = 3): CountRow[] {
  const map = new Map<string, number>();
  for (const raw of items) {
    const v = (raw ?? "").trim();
    if (!v) continue;
    map.set(v, (map.get(v) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, count]) => ({ label, count }));
}

const APPLICATION_STATUS_LABELS: Record<string, string> = {
  Submitted: "Candidatures envoyées",
  Preselected: "Présélectionnées",
  Interview: "Entretiens programmés",
  Offered: "Propositions envoyées",
  Accepted: "Acceptées",
  Rejected: "Refusées",
  Withdrawn: "Retirées",
  Expired: "Expirées",
};

/** Small aggregate used for the previous-period comparison. */
async function summarizePeriod(w: Window): Promise<PeriodSummary> {
  const [newCandidates, paid] = await Promise.all([
    db.user.count({
      where: { role: "Candidate", createdAt: { gte: w.from, lt: w.to } },
    }),
    db.payment.findMany({
      where: { status: "Paid", paidAt: { gte: w.from, lt: w.to } },
      select: { amount: true, currency: true },
    }),
  ]);
  const primary = paid.find((p) => p.currency)?.currency ?? "XOF";
  return {
    newCandidates,
    paidCount: paid.length,
    paidTotal: paid
      .filter((p) => (p.currency ?? primary) === primary)
      .reduce((s, p) => s + (p.amount ?? 0), 0),
    paidCurrency: primary,
  };
}

// ─── Main collector ────────────────────────────────────────────────────────

export async function collectBriefingData(
  type: BriefingType,
  now: Date = new Date()
): Promise<BriefingData> {
  const w = windowFor(type, now);
  const forfait = await getOrCreateForfaitService();

  // Cash-appointment window ("agenda"):
  //  morning → today ; evening → tomorrow ; weekly → next 7 days ; monthly → next 30 days
  let apptFrom: Date;
  let apptTo: Date;
  let cashAppointmentsLabel: string;
  if (type === "daily-morning") {
    apptFrom = atUtc(now, 0);
    apptTo = atUtc(now, 24);
    cashAppointmentsLabel = "Rendez-vous espèces du jour";
  } else if (type === "daily-evening") {
    apptFrom = atUtc(now, 24);
    apptTo = atUtc(now, 48);
    cashAppointmentsLabel = "Rendez-vous espèces de demain";
  } else if (type === "weekly") {
    apptFrom = now;
    apptTo = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
    cashAppointmentsLabel = "Rendez-vous espèces à venir (7 jours)";
  } else {
    apptFrom = now;
    apptTo = new Date(now.getTime() + 30 * 24 * 3600 * 1000);
    cashAppointmentsLabel = "Rendez-vous espèces à venir (30 jours)";
  }

  const [
    newUsers,
    paidPaymentsRaw,
    activeCandidates,
    cashApptsRaw,
    appByStatus,
    prev,
  ] = await Promise.all([
    // New candidate registrations in the window
    db.user.findMany({
      where: { role: "Candidate", createdAt: { gte: w.from, lt: w.to } },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        createdAt: true,
        candidateProfile: {
          select: { department: true, profession: true, italianLevel: true },
        },
        payments: {
          select: {
            status: true,
            provider: true,
            amount: true,
            currency: true,
            scheduledAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    // Payments marked Paid inside the window
    db.payment.findMany({
      where: { status: "Paid", paidAt: { gte: w.from, lt: w.to } },
      select: {
        id: true,
        amount: true,
        currency: true,
        provider: true,
        paidAt: true,
        user: { select: { firstName: true, lastName: true, email: true, phone: true } },
      },
      orderBy: { paidAt: "desc" },
    }),
    // Every active candidate (for the unpaid computation)
    db.user.findMany({
      where: { role: "Candidate", isActive: true },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        createdAt: true,
        hasFormationAccess: true,
        candidateProfile: {
          select: { department: true, profession: true, italianLevel: true },
        },
        payments: {
          select: {
            status: true,
            provider: true,
            amount: true,
            currency: true,
            scheduledAt: true,
          },
        },
      },
    }),
    // Pending cash appointments
    db.payment.findMany({
      where: {
        provider: "cash",
        status: "Pending",
        scheduledAt: { gte: apptFrom, lt: apptTo },
      },
      select: {
        id: true,
        amount: true,
        currency: true,
        scheduledAt: true,
        user: { select: { firstName: true, lastName: true, email: true, phone: true } },
      },
      orderBy: { scheduledAt: "asc" },
    }),
    // Applications by status (weekly/monthly only)
    type === "weekly" || type === "monthly"
      ? db.application.groupBy({ by: ["status"], _count: { _all: true } })
      : Promise.resolve([]),
    // Previous period comparison (weekly/monthly only)
    type === "weekly"
      ? summarizePeriod({
          from: new Date(w.from.getTime() - 7 * 24 * 3600 * 1000),
          to: w.from,
        })
      : type === "monthly"
        ? summarizePeriod({
            from: new Date(
              Date.UTC(
                w.from.getUTCFullYear(),
                w.from.getUTCMonth() - 1,
                1,
                0,
                0,
                0,
                0
              )
            ),
            to: new Date(
              Date.UTC(w.from.getUTCFullYear(), w.from.getUTCMonth(), 1, 0, 0, 0, 0)
            ),
          })
        : Promise.resolve(undefined),
  ]);

  // ─── Unpaid candidates: (a) no Paid payment at all + (b) Pending request ──
  const unpaidRows: PersonRow[] = [];
  let unpaidNoPaymentCount = 0;
  let unpaidPendingCount = 0;
  let unpaidTotalDue = 0;
  let unpaidCurrency = forfait.currency || "XOF";

  for (const c of activeCandidates) {
    const paid = c.payments.some((p) => p.status === "Paid");
    if (paid) continue; // inscription réglée

    const pending = c.payments.find((p) => p.status === "Pending");
    const row: PersonRow = {
      id: c.id,
      name: fullName(c),
      email: c.email,
      phone: c.phone,
      department: c.candidateProfile?.department ?? null,
      profession:
        c.candidateProfile?.profession ?? c.candidateProfile?.desiredJob ?? null,
      createdAt: c.createdAt.toISOString(),
      paymentState: pending ? "pending" : "no-payment",
      provider: pending?.provider ?? null,
      scheduledAt: pending?.scheduledAt?.toISOString() ?? null,
      amountDue: pending ? pending.amount : forfait.price,
      currency: pending ? pending.currency : forfait.currency,
      daysWaiting: Math.max(
        0,
        Math.floor((now.getTime() - c.createdAt.getTime()) / (24 * 3600 * 1000))
      ),
    };
    unpaidRows.push(row);
    if (pending) unpaidPendingCount += 1;
    else unpaidNoPaymentCount += 1;
    unpaidTotalDue += row.amountDue;
  }
  unpaidRows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)); // oldest first

  // ─── New candidates rows ──────────────────────────────────────────────────
  const newRows: PersonRow[] = newUsers.map((c) => {
    const pending = c.payments.find((p) => p.status === "Pending");
    return {
      id: c.id,
      name: fullName(c),
      email: c.email,
      phone: c.phone,
      department: c.candidateProfile?.department ?? null,
      profession:
        c.candidateProfile?.profession ?? c.candidateProfile?.desiredJob ?? null,
      createdAt: c.createdAt.toISOString(),
      paymentState: pending ? "pending" : "no-payment",
      provider: pending?.provider ?? null,
      scheduledAt: pending?.scheduledAt?.toISOString() ?? null,
      amountDue: pending ? pending.amount : forfait.price,
      currency: pending ? pending.currency : forfait.currency,
      daysWaiting: Math.max(
        0,
        Math.floor((now.getTime() - c.createdAt.getTime()) / (24 * 3600 * 1000))
      ),
    };
  });

  // ─── Paid rows ────────────────────────────────────────────────────────────
  const paidRows: PaymentRow[] = paidPaymentsRaw.map((p) => ({
    id: p.id,
    name: fullName(p.user),
    email: p.user.email,
    phone: p.user.phone,
    amount: p.amount,
    currency: p.currency,
    provider: p.provider,
    paidAt: p.paidAt.toISOString(),
  }));

  // Primary currency = the one used by the largest number of paid payments
  const currencyCounts = new Map<string, number>();
  for (const p of paidRows) {
    const k = p.currency || "XOF";
    currencyCounts.set(k, (currencyCounts.get(k) ?? 0) + 1);
  }
  const paidCurrency =
    Array.from(currencyCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    "XOF";
  const paidTotal = paidRows
    .filter((p) => (p.currency || paidCurrency) === paidCurrency)
    .reduce((s, p) => s + p.amount, 0);

  const providerCounts = topCounts(paidRows.map((p) => p.provider), 5).map((r) => ({
    label: providerLabel(r.label),
    count: r.count,
  }));

  const cashRows: CashAppointmentRow[] = cashApptsRaw.map((p) => ({
    id: p.id,
    name: fullName(p.user),
    email: p.user.email,
    phone: p.user.phone,
    amount: p.amount,
    currency: p.currency,
    scheduledAt: p.scheduledAt.toISOString(),
  }));

  const data: BriefingData = {
    type,
    typeLabel: BRIEFING_LABELS[type],
    periodLabel: periodLabelFor(type, w),
    from: w.from.toISOString(),
    to: w.to.toISOString(),
    generatedAt: now.toISOString(),

    newCandidatesCount: newRows.length,
    newCandidates: newRows,

    paidCount: paidRows.length,
    paidTotal,
    paidCurrency,
    paidByProvider: providerCounts,
    paidPayments: paidRows,

    unpaidCount: unpaidRows.length,
    unpaidNoPaymentCount,
    unpaidPendingCount,
    unpaidTotalDue,
    unpaidCurrency: forfait.currency || "XOF",
    unpaidOldest: unpaidRows,

    cashAppointments: cashRows,
    cashAppointmentsLabel,
  };

  if (type === "weekly" || type === "monthly") {
    data.previousPeriod = prev;
    data.topDepartments = topCounts(newRows.map((r) => r.department));
    data.topProfessions = topCounts(newRows.map((r) => r.profession));
    data.byItalianLevel = topCounts(
      activeCandidates.map((c) => c.candidateProfile?.italianLevel ?? null),
      8
    );
    data.applicationsByStatus = appByStatus.map((a) => ({
      label: APPLICATION_STATUS_LABELS[a.status] ?? a.status,
      count: a._count._all,
    }));
    data.totalCandidates = activeCandidates.length;
    data.candidatesWithAccess = activeCandidates.filter((c) => c.hasFormationAccess).length;
  }

  return data;
}

export function providerLabel(provider: string | null | undefined): string {
  if (provider === "wave") return "Wave";
  if (provider === "orange-money") return "Orange Money";
  if (provider === "cash") return "Espèces";
  if (provider === "stripe") return "Carte bancaire";
  return provider || "—";
}
