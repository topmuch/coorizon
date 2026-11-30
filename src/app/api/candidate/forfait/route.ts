import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { ROLES } from "@/lib/permissions";
import { getOrCreateForfaitService } from "@/lib/forfait";
import { audit } from "@/lib/auth/audit";
import { notifyAdmins } from "@/lib/notifications";
import { sendEmail, sendAdminAlert, emailWrap } from "@/lib/email";
import { formatAmount } from "@/lib/format-currency";
import { getPlatformSettings } from "@/lib/platform-settings";

/**
 * POST /api/candidate/forfait
 *
 * Candidate requests to pay the inscription (formation forfait). Body:
 *   { method: "wave" | "orange-money", phone?: string }
 *
 * Creates a Pending payment linked to the forfait service with the chosen
 * payment method (Wave / Orange Money) and the contact number. The
 * administration validates it in the "Paiements" / "Forfait" tabs — the
 * candidate CANNOT self-confirm this payment.
 *
 * If a request is already pending, the method / phone are UPDATED (the
 * candidate may change their choice until the payment is confirmed).
 *
 * Response: 201 { payment, updated: boolean }
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    if (session.user.role !== ROLES.Candidate) {
      return Response.json({ error: "Réservé aux candidats." }, { status: 403 });
    }

    const body = (await req.json().catch(() => null)) as
      | { method?: unknown; phone?: unknown }
      | null;

    // ─── Validate the payment method ──────────────────────────────────────
    const methodRaw = typeof body?.method === "string" ? body.method.toLowerCase() : "";
    if (methodRaw !== "wave" && methodRaw !== "orange-money") {
      return Response.json(
        { error: "Veuillez choisir un moyen de paiement (Wave ou Orange Money)." },
        { status: 400 }
      );
    }
    const method: "wave" | "orange-money" = methodRaw;
    const methodLabel = method === "wave" ? "Wave" : "Orange Money";

    // ─── Validate the optional phone number ───────────────────────────────
    let phone: string | null = null;
    if (typeof body?.phone === "string" && body.phone.trim().length > 0) {
      const cleaned = body.phone.trim().replace(/\s+/g, " ");
      const digits = cleaned.replace(/\D/g, "");
      if (digits.length < 7 || digits.length > 20) {
        return Response.json(
          { error: "Le numéro de téléphone semble invalide (7 à 20 chiffres)." },
          { status: 400 }
        );
      }
      phone = cleaned;
    }

    const user = await db.user.findUnique({
      where: { id: session.user.id },
      select: { hasFormationAccess: true },
    });
    if (user?.hasFormationAccess) {
      return Response.json(
        { error: "Vous avez déjà accès complet à la plateforme." },
        { status: 400 }
      );
    }

    const service = await getOrCreateForfaitService();

    const existingPending = await db.payment.findFirst({
      where: { userId: session.user.id, serviceId: service.id, status: "Pending" },
      select: { id: true },
    });

    // Create OR update (change of method / phone while still pending).
    const updated = Boolean(existingPending);
    const payment = existingPending
      ? await db.payment.update({
          where: { id: existingPending.id },
          data: {
            amount: service.price,
            currency: service.currency,
            description: service.name,
            provider: method,
            phone,
          },
          select: { id: true, amount: true, currency: true, status: true, createdAt: true },
        })
      : await db.payment.create({
          data: {
            userId: session.user.id,
            serviceId: service.id,
            amount: service.price,
            currency: service.currency,
            description: service.name,
            status: "Pending",
            provider: method,
            phone,
          },
          select: { id: true, amount: true, currency: true, status: true, createdAt: true },
        });

    await audit({
      actorId: session.user.id,
      action: updated ? "forfait.request_updated" : "forfait.request",
      targetType: "Payment",
      targetId: payment.id,
      metadata: { amount: payment.amount, currency: payment.currency, method, phone },
      req,
    });

    // ─── Admin notifications (in-app + email) ─────────────────────────────
    const settings = await getPlatformSettings();
    const amountLabel = formatAmount(payment.amount, payment.currency);
    const clientName =
      `${session.user.firstName ?? ""} ${session.user.lastName ?? ""}`.trim() ||
      session.user.email;
    const dateLabel = new Date().toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    const adminMessage =
      `Monsieur ${clientName} ${updated ? "a mis à jour sa demande" : "vient de s'inscrire"} et souhaite payer son inscription (${amountLabel}) par ${methodLabel}. ` +
      `Email : ${session.user.email} · Téléphone : ${phone ?? "non communiqué"} · Date : ${dateLabel}.`;

    // Visual notification: badge on the "Paiements" section of the back-office.
    await notifyAdmins({
      type: "Info",
      title: updated
        ? `Demande de paiement mise à jour — ${clientName}`
        : `Nouvelle demande de paiement — ${clientName}`,
      message: adminMessage,
      link: "dashboard?section=payments",
    });

    // Alert email to every administrator.
    await sendAdminAlert(
      updated
        ? "COORIZON — Demande de paiement mise à jour"
        : "COORIZON — Nouvelle demande de paiement d'inscription",
      emailWrap(
        updated ? "Demande de paiement mise à jour" : "Nouvelle demande de paiement",
        [
          `Client : Monsieur ${clientName} (${session.user.email})`,
          `Montant : ${amountLabel}`,
          `Moyen de paiement souhaité : ${methodLabel}`,
          `Téléphone : ${phone ?? "non communiqué"}`,
          `Date : ${dateLabel}`,
          "",
          "La demande est visible dans le back-office, onglet Paiements (section « Demandes de paiement ») et onglet Forfait Formation.",
        ]
      ),
      "payment"
    );

    // ─── Confirmation email to the candidate ──────────────────────────────
    await sendEmail({
      to: session.user.email,
      subject: "COORIZON — Votre demande de paiement est enregistrée",
      body: emailWrap("Demande de paiement enregistrée", [
        `Bonjour ${clientName},`,
        "",
        `Votre demande de paiement par ${methodLabel} (${amountLabel}) a été enregistrée${
          updated ? " et mise à jour" : ""
        }.`,
        "Un administrateur vous contactera très prochainement pour finaliser le paiement de votre inscription.",
        settings.forfait.durationLabel
          ? `Forfait : ${settings.forfait.name} — ${settings.forfait.durationLabel}.`
          : `Forfait : ${settings.forfait.name}.`,
      ]),
      template: "payment",
      userId: session.user.id,
    });

    return Response.json({ payment, updated }, { status: 201 });
  } catch (error) {
    return authErrorResponse(error);
  }
}
