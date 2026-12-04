import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { isAdmin } from "@/lib/permissions";
import { audit } from "@/lib/auth/audit";
import { SENEGAL_DEPARTMENTS } from "@/lib/senegal-data";

/**
 * GET /api/admin/classes[?department=Dakar]
 *
 * List the training classes ("classes de formation") created by the
 * administration. Each class belongs to one Senegal department (the
 * candidate's "centre de formation") and hosts up to `capacity`
 * candidates (default 50).
 *
 * Query params:
 *  - department: filter by department name (optional)
 *
 * Returns: { classes: [{ id, name, department, capacity, memberCount, createdAt }] }
 */
export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    if (!isAdmin(session.user.role)) {
      return Response.json(
        { error: "Accès réservé aux administrateurs." },
        { status: 403 }
      );
    }

    const department =
      req.nextUrl.searchParams.get("department")?.trim() || undefined;

    const classes = await db.trainingClass.findMany({
      where: department ? { department } : undefined,
      include: {
        _count: { select: { members: true, importedStudents: true } },
      },
      orderBy: [{ department: "asc" }, { name: "asc" }],
    });

    return Response.json({
      classes: classes.map((c) => ({
        id: c.id,
        name: c.name,
        department: c.department,
        capacity: c.capacity,
        // Occupants = candidats plateforme + élèves importés (CSV/Word)
        memberCount: c._count.members + c._count.importedStudents,
        createdAt: c.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}

interface CreateClassBody {
  name?: unknown;
  department?: unknown;
  capacity?: unknown;
}

/**
 * POST /api/admin/classes
 *
 * Create a training class inside a department. Body:
 *  - name:       class name (ex. "Classe Médina") — required, unique per department
 *  - department: one of the 46 Senegal departments — required
 *  - capacity:   max candidates (default 50)
 *
 * Admin/SuperAdmin only.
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

    let body: CreateClassBody;
    try {
      body = (await req.json()) as CreateClassBody;
    } catch {
      return Response.json({ error: "Corps de requête invalide." }, { status: 400 });
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const department =
      typeof body.department === "string" ? body.department.trim() : "";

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
    if (!SENEGAL_DEPARTMENTS.includes(department)) {
      return Response.json(
        { error: "Département invalide — choisissez l'un des 46 départements du Sénégal." },
        { status: 400 }
      );
    }

    let capacity = 50;
    if (body.capacity !== undefined && body.capacity !== null && body.capacity !== "") {
      const parsed = Number(body.capacity);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 500) {
        return Response.json(
          { error: "La capacité doit être un entier entre 1 et 500." },
          { status: 400 }
        );
      }
      capacity = parsed;
    }

    const existing = await db.trainingClass.findUnique({
      where: { name_department: { name, department } },
      select: { id: true },
    });
    if (existing) {
      return Response.json(
        {
          error: `Une classe « ${name} » existe déjà dans le département de ${department}.`,
        },
        { status: 409 }
      );
    }

    const created = await db.trainingClass.create({
      data: { name, department, capacity },
    });

    await audit({
      actorId: session.user.id,
      action: "admin.class.create",
      targetType: "TrainingClass",
      targetId: created.id,
      metadata: { name, department, capacity },
      req,
    }).catch(() => {});

    return Response.json(
      {
        class: {
          id: created.id,
          name: created.name,
          department: created.department,
          capacity: created.capacity,
          memberCount: 0,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
