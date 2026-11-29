import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { isAdmin } from "@/lib/permissions";
import {
  getActiveSmtpConfig,
  isSmtpConfigured,
  sendViaSmtp,
} from "@/lib/email";

/**
 * POST /api/admin/applications/export-email
 *
 * Send the candidatures list (PDF generated client-side by the SuperAdmin)
 * by email, with the PDF attached. The email is sent via the SMTP server
 * configured in Paramètres > Serveur SMTP and recorded in the EmailLog
 * journal so the admin can audit what was sent.
 *
 * Body: {
 *   to: string          — recipient(s), comma or semicolon separated
 *   subject: string     — email subject
 *   body: string        — plain-text email body
 *   filename: string    — attachment file name (… .pdf)
 *   pdfBase64: string   — base64 (or data-URI) encoded PDF
 * }
 *
 * Response: { ok: true } or { error }
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    if (!isAdmin(session.user.role)) {
      return Response.json(
        { error: "Accès réservé aux administrateurs." },
        { status: 403 }
      );
    }

    const payload = (await req.json().catch(() => null)) as {
      to?: string;
      subject?: string;
      body?: string;
      filename?: string;
      pdfBase64?: string;
    } | null;
    if (!payload) {
      return Response.json({ error: "Corps de requête invalide." }, { status: 400 });
    }

    const toRaw = String(payload.to ?? "").trim();
    const subject = String(payload.subject ?? "").trim();
    const body = String(payload.body ?? "");
    const filename =
      String(payload.filename ?? "")
        .replace(/[^\w.\-() ]/g, "_")
        .trim() || "candidatures-coorizon.pdf";
    const safeFilename = filename.toLowerCase().endsWith(".pdf")
      ? filename
      : `${filename}.pdf`;
    const pdfBase64 = String(payload.pdfBase64 ?? "").replace(
      /^data:application\/pdf;base64,/,
      ""
    );

    if (!toRaw) {
      return Response.json(
        { error: "Veuillez renseigner l'adresse email du destinataire." },
        { status: 400 }
      );
    }
    if (!subject) {
      return Response.json(
        { error: "Veuillez renseigner l'objet de l'email." },
        { status: 400 }
      );
    }
    if (!pdfBase64) {
      return Response.json(
        { error: "Le fichier PDF joint est absent. Générez la liste avant l'envoi." },
        { status: 400 }
      );
    }

    const recipients = Array.from(
      new Set(
        toRaw
          .split(/[,;\s]+/)
          .map((v) => v.trim())
          .filter((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
      )
    );
    if (recipients.length === 0) {
      return Response.json(
        { error: "Adresse email du destinataire invalide." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(pdfBase64, "base64");
    if (buffer.length < 200 || buffer.subarray(0, 4).toString() !== "%PDF") {
      return Response.json({ error: "Fichier PDF invalide." }, { status: 400 });
    }
    if (buffer.length > 8 * 1024 * 1024) {
      return Response.json(
        { error: "Le PDF dépasse la taille maximale autorisée (8 Mo)." },
        { status: 413 }
      );
    }

    const cfg = await getActiveSmtpConfig();
    if (!isSmtpConfigured(cfg)) {
      return Response.json(
        {
          error:
            "Aucun serveur SMTP configuré. Renseignez le serveur SMTP dans Paramètres > Serveur SMTP avant d'envoyer des emails.",
        },
        { status: 400 }
      );
    }

    const result = await sendViaSmtp(cfg, {
      to: recipients.join(", "),
      subject,
      text: body,
      attachments: [
        { filename: safeFilename, content: buffer, contentType: "application/pdf" },
      ],
    });

    await db.emailLog
      .create({
        data: {
          toEmail: recipients.join(", "),
          subject,
          body: `${body}\n\n[Pièce jointe : ${safeFilename}]`,
          template: "export",
          status: result.ok ? "Sent" : "Failed",
          provider: "smtp",
          error:
            result.error ??
            (result.tlsInsecure
              ? "Envoyé avec un certificat SSL non vérifié (certificat générique de l'hébergeur)."
              : null),
        },
      })
      .catch(() => {});

    if (!result.ok) {
      return Response.json(
        { error: result.error ?? "Échec de l'envoi de l'email." },
        { status: 502 }
      );
    }

    return Response.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
