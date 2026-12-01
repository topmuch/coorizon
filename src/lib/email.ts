import nodemailer from "nodemailer";
import { db } from "@/lib/db";
import {
  getPlatformSettings,
  type NotificationConfig,
  type SmtpConfig,
} from "@/lib/platform-settings";

/**
 * Email notification service for COORIZON.
 *
 * Every email attempt is recorded in the EmailLog table so the SuperAdmin can
 * audit what was sent (see the "Emails & notifications" settings card).
 *
 * Delivery:
 *  - SMTP credentials are configured from the SuperAdmin settings ( Paramètres
 *    > Serveur SMTP ). They take priority over the legacy SMTP_* environment
 *    variables.
 *  - If neither is configured, the email is recorded with provider "log"
 *    (simulated sending) so the flow stays testable without SMTP credentials.
 *
 * Sending is non-blocking and never throws: notification failures must not
 * break the main operation (registration, payment, messaging…).
 */

export type EmailTemplate =
  | "registration"
  | "payment"
  | "message"
  | "account"
  | "forfait"
  | "briefing";

interface SendEmailInput {
  to: string;
  subject: string;
  body: string;
  template: EmailTemplate;
  userId?: string | null;
}

interface SendEmailResult {
  ok: boolean;
  skipped?: boolean;
  provider?: "smtp" | "log";
}

/** Template → notification switch that controls it. */
const TEMPLATE_SWITCH: Record<EmailTemplate, keyof NotificationConfig> = {
  registration: "emailRegistration",
  payment: "emailPayment",
  message: "emailMessages",
  account: "emailEnabled",
  forfait: "emailPayment",
};

function envSmtpConfig(): SmtpConfig {
  return {
    host: process.env.SMTP_HOST ?? "",
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === "true",
    username: process.env.SMTP_USER ?? "",
    password: process.env.SMTP_PASS ?? "",
    fromName: "COORIZON",
    fromEmail: process.env.SMTP_FROM_EMAIL ?? "no-reply@coorizon.com",
  };
}

/** Active SMTP config: SuperAdmin settings first, env vars as legacy fallback. */
export async function getActiveSmtpConfig(): Promise<SmtpConfig> {
  try {
    const settings = await getPlatformSettings();
    if (settings.smtp.host) return settings.smtp;
  } catch {
    // Fall through to env config.
  }
  return envSmtpConfig();
}

export function isSmtpConfigured(cfg: SmtpConfig): boolean {
  return Boolean(cfg.host);
}

export async function smtpConfigured(): Promise<boolean> {
  return isSmtpConfigured(await getActiveSmtpConfig());
}

export function buildFromLine(cfg: SmtpConfig): string {
  const name = cfg.fromName || "COORIZON";
  const email = cfg.fromEmail || "no-reply@coorizon.com";
  return `${name} <${email}>`;
}

/**
 * Node.js TLS error codes that indicate a server certificate problem
 * (hostname mismatch, self-signed, expired, unknown issuer…).
 * Very common on shared hosting where the mail server still presents the
 * provider's default certificate instead of one issued for the mail domain.
 */
const TLS_CERT_ERROR_CODES = new Set([
  "ERR_TLS_CERT_ALTNAME_INVALID",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "CERT_HAS_EXPIRED",
]);

function isTlsCertError(e: unknown): boolean {
  const err = e as { code?: string; message?: string };
  if (err?.code && TLS_CERT_ERROR_CODES.has(err.code)) return true;
  const msg = (err?.message ?? "").toLowerCase();
  return (
    msg.includes("does not match certificate") ||
    msg.includes("self-signed certificate") ||
    msg.includes("self signed certificate") ||
    msg.includes("unable to verify the first certificate") ||
    msg.includes("unable to get local issuer certificate")
  );
}

/** Translate a raw SMTP error into a clear, actionable French message. */
export function translateSmtpError(e: unknown, cfg?: SmtpConfig): string {
  const err = e as { code?: string; responseCode?: number; message?: string; response?: string };
  const raw = err?.message ?? "Échec de l'envoi SMTP.";
  const lower = raw.toLowerCase();
  const host = cfg?.host ? ` « ${cfg.host} »` : "";

  if (isTlsCertError(e)) {
    return `Le certificat SSL du serveur${host} ne couvre pas ce nom de domaine (certificat générique de l'hébergeur). Demandez à votre hébergeur d'installer un certificat valide pour ${cfg?.host ?? "votre serveur mail"} (AutoSSL / Let's Encrypt), ou utilisez le nom d'hôte technique fourni par votre hébergeur.`;
  }
  if (
    lower.includes("authentication") ||
    lower.includes("invalid login") ||
    lower.includes("auth") ||
    lower.includes("535") ||
    lower.includes("530") ||
    lower.includes("credentials")
  ) {
    return `Le serveur${host} a refusé les identifiants : vérifiez le nom d'utilisateur et le mot de passe SMTP.`;
  }
  if (
    err?.code === "ENOTFOUND" ||
    err?.code === "ECONNREFUSED" ||
    err?.code === "ETIMEDOUT" ||
    lower.includes("getaddrinfo") ||
    lower.includes("timeout") ||
    lower.includes("econnrefused") ||
    lower.includes("etimedout")
  ) {
    return `Impossible de joindre le serveur${host} (port ${cfg?.port ?? "?"}) : vérifiez l'hôte, le port et que votre hébergeur autorise les connexions sortantes.`;
  }
  if (
    lower.includes("sender address rejected") ||
    lower.includes("not permitted") ||
    lower.includes("relay access denied") ||
    lower.includes("554")
  ) {
    return `Le serveur refuse l'expédition : vérifiez l'email de l'expéditeur (il doit appartenir à un domaine autorisé par le serveur SMTP).`;
  }
  return raw;
}

export interface SmtpSendResult {
  ok: boolean;
  /** Actionable French error message when ok is false. */
  error?: string;
  /** true when the send only succeeded because certificate verification was
   *  relaxed (server certificate does not cover the configured hostname). */
  tlsInsecure?: boolean;
}

/**
 * Shared SMTP sender used by every outgoing email (notifications + test).
 *
 * Strategy: try a strict TLS connection first. If the failure is purely a
 * server certificate problem (hostname mismatch / self-signed — frequent on
 * shared hosting), retry once with certificate verification relaxed. The
 * connection remains encrypted either way; only the server identity check is
 * skipped on the retry, and the caller is informed via `tlsInsecure`.
 */
export async function sendViaSmtp(
  cfg: SmtpConfig,
  mail: {
    to: string;
    subject: string;
    text: string;
    /** Optional HTML body (rich layout — used by the scheduled briefings). */
    html?: string;
    /** Optional file attachments (e.g. the candidatures PDF exported by the admin). */
    attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
  }
): Promise<SmtpSendResult> {
  const send = (rejectUnauthorized: boolean) => {
    const transport = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port || 587,
      secure: cfg.secure,
      auth:
        cfg.username && cfg.password
          ? { user: cfg.username, pass: cfg.password }
          : undefined,
      tls: { rejectUnauthorized },
    });
    return transport.sendMail({
      from: buildFromLine(cfg),
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      ...(mail.html ? { html: mail.html } : {}),
      ...(mail.attachments && mail.attachments.length > 0
        ? { attachments: mail.attachments }
        : {}),
    });
  };

  try {
    await send(true);
    return { ok: true };
  } catch (e) {
    if (!isTlsCertError(e)) {
      return { ok: false, error: translateSmtpError(e, cfg) };
    }
    // Certificate mismatch: retry with verification relaxed so shared-hosting
    // setups keep working while a valid certificate is not installed yet.
    try {
      await send(false);
      return { ok: true, tlsInsecure: true };
    } catch (e2) {
      return { ok: false, error: translateSmtpError(e2, cfg) };
    }
  }
}

async function deliver(
  cfg: SmtpConfig,
  input: SendEmailInput
): Promise<{ provider: "smtp" | "log"; error?: string; tlsInsecure?: boolean }> {
  if (!isSmtpConfigured(cfg)) {
    // No SMTP credentials: simulated sending (recorded in the journal).
    return { provider: "log" };
  }
  const result = await sendViaSmtp(cfg, {
    to: input.to,
    subject: input.subject,
    text: input.body,
  });
  return {
    provider: "smtp",
    error: result.error,
    tlsInsecure: result.tlsInsecure,
  };
}

/**
 * Send a notification email (if the corresponding switch is enabled in the
 * platform settings) and record it in the EmailLog journal.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  try {
    const settings = await getPlatformSettings();
    const notif = settings.notifications;

    const templateSwitch = TEMPLATE_SWITCH[input.template];
    const enabled =
      notif.emailEnabled && Boolean(notif[templateSwitch] as boolean);
    if (!enabled) {
      await db.emailLog
        .create({
          data: {
            toEmail: input.to,
            subject: input.subject,
            body: input.body,
            template: input.template,
            status: "Skipped",
            provider: "log",
            userId: input.userId ?? null,
          },
        })
        .catch(() => {});
      return { ok: false, skipped: true };
    }

    const cfg = await getActiveSmtpConfig();
    const { provider, error, tlsInsecure } = await deliver(cfg, input);
    await db.emailLog
      .create({
        data: {
          toEmail: input.to,
          subject: input.subject,
          body: input.body,
          template: input.template,
          status: error ? "Failed" : "Sent",
          provider,
          error:
            error ??
            (tlsInsecure
              ? `Envoyé avec un certificat SSL non vérifié : le certificat du serveur ne couvre pas « ${cfg.host} » (certificat générique de l'hébergeur). Connexion chiffrée, vérification du nom tolérée.`
              : null),
          userId: input.userId ?? null,
        },
      })
      .catch(() => {});
    return { ok: !error, provider };
  } catch {
    // Email notifications must never break the main flow.
    return { ok: false };
  }
}

/** Simple HTML-stripped text wrapper so emails stay readable. */
export function emailWrap(title: string, lines: string[]): string {
  return [
    `COORIZON — ${title}`,
    "",
    ...lines,
    "",
    "— L'équipe COORIZON",
    "Formation en italien & accompagnement à l'immigration professionnelle vers l'Italie.",
  ].join("\n");
}

/**
 * Send an administrative alert email to the configured alert recipient (if
 * any) plus every Admin / SuperAdmin account email.
 */
export async function sendAdminAlert(
  subject: string,
  body: string,
  template: EmailTemplate
): Promise<void> {
  try {
    const settings = await getPlatformSettings();
    if (!settings.notifications.adminAlerts) return;

    const admins = await db.user.findMany({
      where: { role: { in: ["Admin", "SuperAdmin"] }, isActive: true },
      select: { email: true },
    });

    const recipients = new Set<string>();
    if (settings.notifications.alertRecipient) {
      recipients.add(settings.notifications.alertRecipient);
    }
    for (const a of admins) recipients.add(a.email);

    await Promise.all(
      Array.from(recipients).map((to) =>
        sendEmail({ to, subject, body, template })
      )
    );
  } catch {
    // Never break the main flow.
  }
}
