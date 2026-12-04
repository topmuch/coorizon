import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { isAdmin } from "@/lib/permissions";
import { audit } from "@/lib/auth/audit";
import { normalizeSenegalPhone } from "@/lib/class-import";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/admin/classes/[id]/students  — body: { firstName, lastName?, phone?, reference? }
 *
 * Ajout manuel d'un élève (sans compte plateforme) dans une classe.
 * Mêmes règles que l'import : capacité respectée, pas de doublon
 * (téléphone ou nom déjà présent).
 *
 * Admin/SuperAdmin only.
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
    let body: {
      firstName?: unknown;
      lastName?: unknown;
      phone?: unknown;
      reference?: unknown;
    };
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "Corps de requête invalide." }, { status: 400 });
    }

    const firstName =
      typeof body.firstName === "string" ? body.firstName.trim() : "";
    const lastName = typeof body.lastName === "string" ? body.lastName.trim() : "";
    const phoneRaw = typeof body.phone === "string" ? body.phone.trim() : "";
    const reference =
      typeof body.reference === "string" ? body.reference.trim() : "";

    if (!firstName) {
      return Response.json({ error: "Le prénom est obligatoire." }, { status: 400 });
    }
    if (firstName.length > 80 || lastName.length > 80) {
      return Response.json(
        { error: "Prénom / nom trop longs (80 caractères max)." },
        { status: 400 }
      );
    }

    let phone: string | null = null;
    if (phoneRaw) {
      phone = normalizeSenegalPhone(phoneRaw);
      if (!phone) {
        return Response.json(
          {
            error:
              "Numéro de téléphone invalide — format sénégalais attendu (ex. 77 123 45 67, +221…).",
          },
          { status: 400 }
        );
      }
    }

    const trainingClass = await db.trainingClass.findUnique({ where: { id } });
    if (!trainingClass) {
      return Response.json({ error: "Classe introuvable." }, { status: 404 });
    }

    // Capacité
    const occupancy =
      (await db.classStudent.count({ where: { classId: id } })) +
      (await db.candidateProfile.count({ where: { trainingClassId: id } }));
    if (occupancy >= trainingClass.capacity) {
      return Response.json(
        {
          error: `La classe « ${trainingClass.name} » est complète (${occupancy}/${trainingClass.capacity}).`,
        },
        { status: 409 }
      );
    }

    // Doublons
    if (phone) {
      const dupPhone = await db.classStudent.findFirst({
        where: { classId: id, phone },
        select: { id: true },
      });
      if (dupPhone) {
        return Response.json(
          { error: `Un élève avec le téléphone ${phone} figure déjà dans la classe.` },
          { status: 409 }
        );
      }
    }
    const dupName = await db.classStudent.findFirst({
      where: {
        classId: id,
        firstName: { equals: firstName, },
        lastName: { equals: lastName },
      },
      select: { id: true },
    });
    if (dupName) {
      return Response.json(
        { error: `${firstName} ${lastName} figure déjà dans la classe.` },
        { status: 409 }
      );
    }

    const created = await db.classStudent.create({
      data: {
        classId: id,
        firstName,
        lastName,
        phone,
        reference: reference || null,
        source: "manual",
      },
    });

    await audit({
      actorId: session.user.id,
      action: "admin.class.student.add",
      targetType: "TrainingClass",
      targetId: id,
      metadata: {
        studentId: created.id,
        firstName,
        lastName,
        phone,
        className: trainingClass.name,
      },
      req,
    }).catch(() => {});

    return Response.json(
      {
        student: {
          id: created.id,
          firstName: created.firstName,
          lastName: created.lastName,
          phone: created.phone,
          reference: created.reference,
          source: created.source,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}

/**
 * DELETE /api/admin/classes/[id]/students?studentId=...
 *
 * Retire un élève importé de la classe (l'enregistrement est supprimé).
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
    const studentId = req.nextUrl.searchParams.get("studentId")?.trim() ?? "";
    if (!studentId) {
      return Response.json({ error: "Élève manquant." }, { status: 400 });
    }

    const student = await db.classStudent.findUnique({
      where: { id: studentId },
    });
    if (!student || student.classId !== id) {
      return Response.json(
        { error: "Cet élève n'appartient pas à cette classe." },
        { status: 404 }
      );
    }

    await db.classStudent.delete({ where: { id: studentId } });

    await audit({
      actorId: session.user.id,
      action: "admin.class.student.remove",
      targetType: "TrainingClass",
      targetId: id,
      metadata: {
        studentId,
        firstName: student.firstName,
        lastName: student.lastName,
      },
      req,
    }).catch(() => {});

    return Response.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
