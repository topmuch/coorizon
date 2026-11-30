import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { isAdmin } from "@/lib/permissions";
import { audit } from "@/lib/auth/audit";
import { notify } from "@/lib/notifications";
import { findForfaitService } from "@/lib/forfait";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * DELETE /api/admin/applications/[id]?kind=offer|formation
 *
 * Permanently remove an entry from the merged admin candidatures list:
 *  - kind "offer"     : deletes the Application record (history + interviews
 *                       are removed by database cascade).
 *  - kind "formation" : deletes the Forfait Formation payment record —
 *                       the merged entry IS that payment.
 *
 * When kind is omitted, the id is resolved automatically (Application first,
 * then Payment). Admin/SuperAdmin only. Writes an audit entry and notifies
 * the candidate in-app.
 */
export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await requireSession();
    if (!isAdmin(session.user.role)) {
      return Response.json(
        { error: "Accès réservé aux administrateurs." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const kind = req.nextUrl.searchParams.get("kind");

    // ─── Resolve what this id refers to ───────────────────────────────────
    let target: "offer" | "formation" | null = null;
    if (kind === "offer" || kind === "formation") {
      target = kind;
    } else {
      const [app, payment] = await Promise.all([
        db.application.findUnique({ where: { id }, select: { id: true } }),
        db.payment.findUnique({ where: { id }, select: { id: true } }),
      ]);
      if (app) target = "offer";
      else if (payment) target = "formation";
    }

    if (target === "offer") {
      const existing = await db.application.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          candidateId: true,
          candidate: { select: { firstName: true, lastName: true, email: true } },
          jobOffer: { select: { title: true } },
        },
      });
      if (!existing) {
        return Response.json(
          { error: "Candidature introuvable ou déjà supprimée." },
          { status: 404 }
        );
      }

      await db.application.delete({ where: { id } });

      // Best-effort in-app notification to the candidate.
      await notify({
        userId: existing.candidateId,
        type: "Warning",
        title: "Candidature retirée",
        message: `Votre candidature « ${existing.jobOffer.title} » a été retirée par l'administration.`,
        link: "dashboard?section=applications",
      }).catch(() => {});

      await audit({
        actorId: session.user.id,
        action: "admin.application.delete",
        targetType: "Application",
        targetId: id,
        metadata: {
          kind: "offer",
          status: existing.status,
          offerTitle: existing.jobOffer.title,
          candidateEmail: existing.candidate.email,
        },
        req,
      });

      return Response.json({ ok: true }, { status: 200 });
    }

    if (target === "formation") {
      // The merged "formation" entry is the Forfait Formation payment itself.
      const forfait = await findForfaitService();
      const existing = await db.payment.findUnique({
        where: { id },
        select: {
          id: true,
          description: true,
          status: true,
          serviceId: true,
          userId: true,
          user: { select: { firstName: true, lastName: true, email: true } },
        },
      });
      if (!existing) {
        return Response.json(
          { error: "Candidature introuvable ou déjà supprimée." },
          { status: 404 }
        );
      }
      if (forfait && existing.serviceId !== forfait.id) {
        return Response.json(
          {
            error:
              "Ce paiement n'est pas un Forfait Formation — supprimez-le depuis l'onglet Paiements.",
          },
          { status: 400 }
        );
      }

      await db.payment.delete({ where: { id } });

      // Best-effort in-app notification to the candidate.
      await notify({
        userId: existing.userId,
        type: "Warning",
        title: "Candidature formation retirée",
        message: `Votre inscription au Forfait Formation (${existing.description}) a été retirée par l'administration.`,
        link: "dashboard?section=candidate-payments",
      }).catch(() => {});

      await audit({
        actorId: session.user.id,
        action: "admin.application.delete",
        targetType: "Payment",
        targetId: id,
        metadata: {
          kind: "formation",
          status: existing.status,
          description: existing.description,
          candidateEmail: existing.user.email,
        },
        req,
      });

      return Response.json({ ok: true }, { status: 200 });
    }

    return Response.json(
      { error: "Candidature introuvable ou déjà supprimée." },
      { status: 404 }
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
