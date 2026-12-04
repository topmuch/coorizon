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
 * POST /api/admin/classes/[id]/members  — body: { userId }
 *
 * Assign a candidate to a training class. Business rules enforced:
 *  1. The candidate must have registered (CandidateProfile exists).
 *  2. The Forfait Formation payment must be VALIDATED (status "Paid") —
 *     a candidate who registered and paid by Wave / Orange Money only
 *     becomes assignable once the administration confirms the payment.
 *  3. The class department must match the candidate's training centre
 *     department (CandidateProfile.department). Candidates without a
 *     department can be placed in any class.
 *  4. Capacity: a class can never host more than `capacity` members
 *     (default 50).
 *  5. If the candidate was already assigned to another class, they are
 *     moved (the previous assignment is replaced).
 *
 * Admin/SuperAdmin only. Returns { ok, moved, memberCount }.
 */
export async function POST(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await requireSession();
    if (!isAdmin(session.user.role)) {
      return Response.json(
        { error: "Accès réservé aux administrateurs." },
        { status: 403 }
      );
    }

    const { id } = await params;
    let userId = "";
    try {
      const body = (await req.json()) as { userId?: unknown };
      userId = typeof body.userId === "string" ? body.userId.trim() : "";
    } catch {
      return Response.json({ error: "Corps de requête invalide." }, { status: 400 });
    }
    if (!userId) {
      return Response.json({ error: "Candidat manquant." }, { status: 400 });
    }

    const trainingClass = await db.trainingClass.findUnique({
      where: { id },
    });
    if (!trainingClass) {
      return Response.json({ error: "Classe introuvable." }, { status: 404 });
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        firstName: true,
        lastName: true,
        email: true,
        candidateProfile: {
          select: { department: true, trainingClassId: true },
        },
      },
    });
    if (!user || user.role !== "Candidate") {
      return Response.json(
        { error: "Candidat introuvable." },
        { status: 404 }
      );
    }

    const fullName =
      `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || user.email;

    // ── Rule 2: Forfait Formation payment validated ────────────────────────
    const forfait = await findForfaitService();
    if (forfait) {
      const paidPayment = await db.payment.findFirst({
        where: { userId, serviceId: forfait.id, status: "Paid" },
        select: { id: true },
      });
      if (!paidPayment) {
        return Response.json(
          {
            error:
              "Le paiement du Forfait Formation de ce candidat doit d'abord être validé avant l'affectation à une classe.",
          },
          { status: 400 }
        );
      }
    }

    // ── Rule 3: department match ────────────────────────────────────────────
    const candidateDepartment = user.candidateProfile?.department ?? null;
    if (candidateDepartment && candidateDepartment !== trainingClass.department) {
      return Response.json(
        {
          error: `${fullName} est rattaché au centre de ${candidateDepartment} — choisissez une classe du département de ${candidateDepartment}.`,
        },
        { status: 400 }
      );
    }

    // ── Rule 4: capacity (candidats plateforme + élèves importés) ──────────
    const previousClassId = user.candidateProfile?.trainingClassId ?? null;
    if (previousClassId !== trainingClass.id) {
      const memberCount =
        (await db.candidateProfile.count({
          where: { trainingClassId: trainingClass.id },
        })) +
        (await db.classStudent.count({
          where: { classId: trainingClass.id },
        }));
      if (memberCount >= trainingClass.capacity) {
        return Response.json(
          {
            error: `La classe « ${trainingClass.name} » est complète (${memberCount}/${trainingClass.capacity}). Créez une nouvelle classe ou augmentez la capacité.`,
          },
          { status: 409 }
        );
      }
    }

    // ── Assign (or move) ───────────────────────────────────────────────────
    await db.candidateProfile.upsert({
      where: { userId },
      create: { userId, trainingClassId: trainingClass.id, assignedAt: new Date() },
      update: { trainingClassId: trainingClass.id, assignedAt: new Date() },
    });

    const memberCount =
      (await db.candidateProfile.count({
        where: { trainingClassId: trainingClass.id },
      })) +
      (await db.classStudent.count({
        where: { classId: trainingClass.id },
      }));

    await notify({
      userId,
      type: "Info",
      title: "Affectation à une classe",
      message: `Vous avez été affecté(e) à la classe « ${trainingClass.name} » (centre de ${trainingClass.department}).`,
      link: "dashboard?section=overview",
    }).catch(() => {});

    await audit({
      actorId: session.user.id,
      action: "admin.class.assign",
      targetType: "TrainingClass",
      targetId: trainingClass.id,
      metadata: {
        candidateEmail: user.email,
        candidateName: fullName,
        previousClassId,
        department: trainingClass.department,
      },
      req,
    }).catch(() => {});

    return Response.json({
      ok: true,
      moved: previousClassId !== null && previousClassId !== trainingClass.id,
      memberCount,
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}

/**
 * DELETE /api/admin/classes/[id]/members?userId=...
 *
 * Remove a candidate from this class (assignment cleared — the candidate
 * stays in the candidatures list and can be assigned again later).
 * Admin/SuperAdmin only.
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
    const userId = req.nextUrl.searchParams.get("userId")?.trim() ?? "";
    if (!userId) {
      return Response.json({ error: "Candidat manquant." }, { status: 400 });
    }

    const trainingClass = await db.trainingClass.findUnique({
      where: { id },
    });
    if (!trainingClass) {
      return Response.json({ error: "Classe introuvable." }, { status: 404 });
    }

    const profile = await db.candidateProfile.findUnique({
      where: { userId },
      select: { trainingClassId: true, user: { select: { email: true, firstName: true, lastName: true } } },
    });
    if (!profile || profile.trainingClassId !== id) {
      return Response.json(
        { error: "Ce candidat n'appartient pas à cette classe." },
        { status: 400 }
      );
    }

    await db.candidateProfile.update({
      where: { userId },
      data: { trainingClassId: null, assignedAt: null },
    });

    const fullName =
      `${profile.user.firstName ?? ""} ${profile.user.lastName ?? ""}`.trim() ||
      profile.user.email;

    await notify({
      userId,
      type: "Warning",
      title: "Retrait de classe",
      message: `Vous avez été retiré(e) de la classe « ${trainingClass.name} » (centre de ${trainingClass.department}).`,
      link: "dashboard?section=overview",
    }).catch(() => {});

    await audit({
      actorId: session.user.id,
      action: "admin.class.unassign",
      targetType: "TrainingClass",
      targetId: trainingClass.id,
      metadata: { candidateEmail: profile.user.email, candidateName: fullName },
      req,
    }).catch(() => {});

    return Response.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
