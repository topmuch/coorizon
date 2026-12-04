import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { isAdmin } from "@/lib/permissions";
import { audit } from "@/lib/auth/audit";
import { findForfaitService } from "@/lib/forfait";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/admin/classes/[id]
 *
 * Class detail with its members (candidates affected to this class).
 * For every member we also resolve the state of the Forfait Formation
 * payment (Paid / Pending) so the back-office can see at a glance if the
 * candidate is fully validated.
 *
 * Returns: {
 *   class: { id, name, department, capacity, memberCount, createdAt },
 *   members: [{ userId, firstName, lastName, email, phone, department,
 *               paymentStatus, invoiceNumber, paidAt, assignedAt }],
 *   students: [{ id, firstName, lastName, phone, reference, source, createdAt }]
 * }
 */
export async function GET(_req: NextRequest, { params }: RouteParams) {
  try {
    const session = await requireSession();
    if (!isAdmin(session.user.role)) {
      return Response.json(
        { error: "Accès réservé aux administrateurs." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const trainingClass = await db.trainingClass.findUnique({
      where: { id },
      include: {
        _count: { select: { members: true, importedStudents: true } },
      },
    });
    if (!trainingClass) {
      return Response.json({ error: "Classe introuvable." }, { status: 404 });
    }

    const forfait = await findForfaitService();

    const profiles = await db.candidateProfile.findMany({
      where: { trainingClassId: id },
      select: {
        userId: true,
        department: true,
        assignedAt: true,
        user: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            ...(forfait
              ? {
                  payments: {
                    where: { serviceId: forfait.id, status: { in: ["Paid", "Pending"] as const } },
                    select: {
                      status: true,
                      invoiceNumber: true,
                      paidAt: true,
                    },
                    orderBy: { createdAt: "desc" },
                    take: 1,
                  },
                }
              : {}),
          },
        },
      },
      orderBy: [{ assignedAt: "desc" }, { updatedAt: "desc" }],
    });

    const students = await db.classStudent.findMany({
      where: { classId: id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        reference: true,
        source: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: "asc" }, { firstName: "asc" }],
    });

    return Response.json({
      class: {
        id: trainingClass.id,
        name: trainingClass.name,
        department: trainingClass.department,
        capacity: trainingClass.capacity,
        // Occupants = candidats plateforme + élèves importés
        memberCount:
          trainingClass._count.members + trainingClass._count.importedStudents,
        createdAt: trainingClass.createdAt.toISOString(),
      },
      members: profiles.map((p) => ({
        userId: p.userId,
        firstName: p.user.firstName,
        lastName: p.user.lastName,
        email: p.user.email,
        phone: p.user.phone,
        department: p.department,
        paymentStatus: p.user.payments?.[0]?.status ?? null,
        invoiceNumber: p.user.payments?.[0]?.invoiceNumber ?? null,
        paidAt: p.user.payments?.[0]?.paidAt?.toISOString() ?? null,
        assignedAt: p.assignedAt?.toISOString() ?? null,
      })),
      students: students.map((s) => ({
        id: s.id,
        firstName: s.firstName,
        lastName: s.lastName,
        phone: s.phone,
        reference: s.reference,
        source: s.source,
        createdAt: s.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}

interface PatchClassBody {
  name?: unknown;
  capacity?: unknown;
}

/**
 * PATCH /api/admin/classes/[id]
 *
 * Rename a class and/or change its capacity. Body: { name?, capacity? }.
 * Admin/SuperAdmin only.
 */
export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await requireSession();
    if (!isAdmin(session.user.role)) {
      return Response.json(
        { error: "Accès réservé aux administrateurs." },
        { status: 403 }
      );
    }

    const { id } = await params;
    let body: PatchClassBody;
    try {
      body = (await req.json()) as PatchClassBody;
    } catch {
      return Response.json({ error: "Corps de requête invalide." }, { status: 400 });
    }

    const existing = await db.trainingClass.findUnique({ where: { id } });
    if (!existing) {
      return Response.json({ error: "Classe introuvable." }, { status: 404 });
    }

    const data: { name?: string; capacity?: number } = {};

    if (body.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) {
        return Response.json(
          { error: "Le nom de la classe est obligatoire." },
          { status: 400 }
        );
      }
      if (name.length > 80) {
        return Response.json(
          { error: "Le nom de la classe ne peut pas dépasser 80 caractères." },
          { status: 400 }
        );
      }
      if (name !== existing.name) {
        const duplicate = await db.trainingClass.findUnique({
          where: {
            name_department: { name, department: existing.department },
          },
          select: { id: true },
        });
        if (duplicate) {
          return Response.json(
            {
              error: `Une classe « ${name} » existe déjà dans le département de ${existing.department}.`,
            },
            { status: 409 }
          );
        }
        data.name = name;
      }
    }

    if (body.capacity !== undefined) {
      const parsed = Number(body.capacity);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 500) {
        return Response.json(
          { error: "La capacité doit être un entier entre 1 et 500." },
          { status: 400 }
        );
      }
      const memberCount =
        (await db.candidateProfile.count({ where: { trainingClassId: id } })) +
        (await db.classStudent.count({ where: { classId: id } }));
      if (parsed < memberCount) {
        return Response.json(
          {
            error: `La classe contient déjà ${memberCount} occupant(s) — la capacité ne peut pas être inférieure.`,
          },
          { status: 400 }
        );
      }
      data.capacity = parsed;
    }

    if (Object.keys(data).length === 0) {
      return Response.json({ error: "Aucune modification fournie." }, { status: 400 });
    }

    const updated = await db.trainingClass.update({ where: { id }, data });

    await audit({
      actorId: session.user.id,
      action: "admin.class.update",
      targetType: "TrainingClass",
      targetId: id,
      metadata: { ...data, department: existing.department },
      req,
    }).catch(() => {});

    return Response.json({
      class: {
        id: updated.id,
        name: updated.name,
        department: updated.department,
        capacity: updated.capacity,
      },
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}

/**
 * DELETE /api/admin/classes/[id]
 *
 * Delete a training class. Members are NOT deleted — their assignment is
 * simply removed (trainingClassId set to null), the candidates stay in the
 * candidatures list and can be re-assigned to another class.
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
    const existing = await db.trainingClass.findUnique({
      where: { id },
      include: { _count: { select: { members: true } } },
    });
    if (!existing) {
      return Response.json({ error: "Classe introuvable." }, { status: 404 });
    }

    await db.trainingClass.delete({ where: { id } });

    await audit({
      actorId: session.user.id,
      action: "admin.class.delete",
      targetType: "TrainingClass",
      targetId: id,
      metadata: {
        name: existing.name,
        department: existing.department,
        freedMembers: existing._count.members,
      },
      req,
    }).catch(() => {});

    return Response.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
