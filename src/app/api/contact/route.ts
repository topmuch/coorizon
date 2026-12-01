import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { sendEmail, emailWrap } from "@/lib/email";
import { getPlatformSettings } from "@/lib/platform-settings";

/**
 * Public contact form endpoint.
 *
 * Receives a message from the public "Contact" page and forwards it by email
 * to the COORIZON team: the public contact mailbox, the configured alert
 * recipient (SuperAdmin settings) and every active Admin / SuperAdmin account.
 * Every attempt is journalled in EmailLog via sendEmail (template "message").
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;

    const firstName = clean(body.firstName, 100);
    const lastName = clean(body.lastName, 100);
    const email = clean(body.email, 200).toLowerCase();
    const phone = clean(body.phone, 40);
    const subject = clean(body.subject, 150);
    const message = clean(body.message, 5000);
    const consent = body.consent === true;

    if (!email || !EMAIL_RE.test(email)) {
      return Response.json(
        { error: "Veuillez saisir une adresse email valide." },
        { status: 400 }
      );
    }
    if (!message || message.length < 5) {
      return Response.json(
        { error: "Veuillez écrire votre message (quelques mots minimum)." },
        { status: 400 }
      );
    }
    if (!consent) {
      return Response.json(
        { error: "Veuillez accepter la politique de confidentialité." },
        { status: 400 }
      );
    }

    // Recipients: public mailbox + alert recipient + active admins.
    const recipients = new Set<string>(["contact@coorizon.com"]);
    try {
      const settings = await getPlatformSettings();
      if (settings.notifications.alertRecipient) {
        recipients.add(settings.notifications.alertRecipient);
      }
      const admins = await db.user.findMany({
        where: { role: { in: ["Admin", "SuperAdmin"] }, isActive: true },
        select: { email: true },
      });
      for (const a of admins) recipients.add(a.email);
    } catch {
      // Settings/DB unavailable: the public mailbox alone is enough.
    }
    recipients.delete(email); // never send the visitor a copy of their own request by mistake

    const fullName = [firstName, lastName].filter(Boolean).join(" ") || "Non renseigné";
    const mailSubject = `Contact site — ${subject || "Sans objet"} — ${fullName}`;

    const mailBody = emailWrap("Nouveau message via le formulaire de contact", [
      `Nom : ${fullName}`,
      `Email : ${email}`,
      `Téléphone : ${phone || "Non renseigné"}`,
      `Sujet : ${subject || "Non renseigné"}`,
      "",
      "Message :",
      message,
    ]);

    await Promise.all(
      Array.from(recipients).map((to) =>
        sendEmail({ to, subject: mailSubject, body: mailBody, template: "message" })
      )
    );

    return Response.json({ ok: true });
  } catch {
    return Response.json(
      {
        error:
          "L'envoi a échoué. Réessayez dans un instant ou écrivez directement à contact@coorizon.com.",
      },
      { status: 500 }
    );
  }
}
