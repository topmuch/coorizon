import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { isAdmin } from "@/lib/permissions";
import { audit } from "@/lib/auth/audit";
import {
  parseCsvStudents,
  parseDocxStudents,
  dedupeStudents,
  detectImportKind,
  normalizeSenegalPhone,
  type ParsedStudent,
} from "@/lib/class-import";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 Mo
const MAX_ROWS = 500;

/**
 * POST /api/admin/classes/[id]/import  (multipart/form-data, champ "file")
 *
 * Import en masse d'élèves dans une classe depuis un fichier CSV ou Word
 * (.docx). Chaque ligne doit contenir au minimum le prénom ; le nom, le
 * numéro de téléphone et une référence dossier (ex. FS-2026-000849) sont
 * extraits automatiquement.
 *
 * Règles :
 *  - capacité : la classe ne peut pas dépasser `capacity` occupants
 *    (candidats plateforme + élèves importés) ;
 *  - doublons ignorés : même téléphone ou même nom déjà dans la classe,
 *    ou en double dans le fichier ;
 *  - lignes illisables reportées sans bloquer les autres.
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
    const trainingClass = await db.trainingClass.findUnique({ where: { id } });
    if (!trainingClass) {
      return Response.json({ error: "Classe introuvable." }, { status: 404 });
    }

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return Response.json(
        { error: "Requête invalide — fichier manquant." },
        { status: 400 }
      );
    }

    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return Response.json(
        { error: "Aucun fichier fourni (champ « file »)." },
        { status: 400 }
      );
    }
    if (file.size > MAX_FILE_SIZE) {
      return Response.json(
        { error: "Fichier trop volumineux (max 5 Mo)." },
        { status: 400 }
      );
    }

    const kind = detectImportKind(file.name);
    if (kind === "unsupported") {
      return Response.json(
        {
          error:
            "Format non supporté. Utilisez un fichier .csv ou Word (.docx). Les anciens fichiers .doc doivent être enregistrés au format .docx.",
        },
        { status: 400 }
      );
    }

    // ── Parse du fichier ──────────────────────────────────────────────────
    let parsed;
    try {
      if (kind === "csv") {
        parsed = parseCsvStudents(await file.text());
      } else {
        parsed = parseDocxStudents(Buffer.from(await file.arrayBuffer()));
      }
    } catch (e) {
      return Response.json(
        {
          error:
            e instanceof Error ? e.message : "Impossible de lire le fichier.",
        },
        { status: 400 }
      );
    }

    if (parsed.students.length === 0) {
      return Response.json(
        {
          error:
            "Aucun élève détecté dans le fichier. Chaque ligne doit contenir au moins un prénom (ex. « Prenom ; Nom ; Telephone »).",
          report: { invalid: parsed.invalid, totalRows: parsed.totalRows },
        },
        { status: 400 }
      );
    }
    if (parsed.students.length > MAX_ROWS) {
      return Response.json(
        {
          error: `Le fichier contient ${parsed.students.length} élèves — maximum ${MAX_ROWS} par import.`,
        },
        { status: 400 }
      );
    }

    // ── Occupants existants (pour la déduplication et la capacité) ────────
    const existingStudents = await db.classStudent.findMany({
      where: { classId: id },
      select: { firstName: true, lastName: true, phone: true },
    });
    const existingMembers = await db.candidateProfile.findMany({
      where: { trainingClassId: id },
      select: {
        user: { select: { firstName: true, lastName: true, phone: true } },
      },
    });

    const existingPhones = new Set<string>();
    const existingNames = new Set<string>();
    for (const s of existingStudents) {
      if (s.phone) existingPhones.add(s.phone);
      existingNames.add(
        `nom:${s.firstName.toLowerCase()} ${s.lastName.toLowerCase()}`
      );
    }
    for (const m of existingMembers) {
      const phone = m.user.phone ? normalizeSenegalPhone(m.user.phone) : null;
      if (phone) existingPhones.add(phone);
      const first = m.user.firstName ?? "";
      const last = m.user.lastName ?? "";
      if (first || last) {
        existingNames.add(`nom:${first.toLowerCase()} ${last.toLowerCase()}`);
      }
    }

    const occupancy = existingStudents.length + existingMembers.length;

    const { unique, duplicates } = dedupeStudents(
      parsed.students,
      existingPhones,
      existingNames
    );

    // ── Capacité ──────────────────────────────────────────────────────────
    if (occupancy + unique.length > trainingClass.capacity) {
      const remaining = Math.max(0, trainingClass.capacity - occupancy);
      return Response.json(
        {
          error: `Import refusé : la classe « ${trainingClass.name} » ne peut pas dépasser ${trainingClass.capacity} élèves. Occupants actuels : ${occupancy} — places restantes : ${remaining} — élèves à importer : ${unique.length}. Augmentez la capacité ou répartissez les élèves sur plusieurs classes.`,
        },
        { status: 409 }
      );
    }

    const source = kind === "csv" ? "import_csv" : "import_docx";

    // ── Insertion ─────────────────────────────────────────────────────────
    const inserted: ImportedStudentDTO[] = [];
    for (const s of unique) {
      const created = await db.classStudent.create({
        data: {
          classId: id,
          firstName: s.firstName,
          lastName: s.lastName,
          phone: s.phone,
          reference: s.reference,
          source,
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          reference: true,
          source: true,
        },
      });
      inserted.push(created);
    }

    const occupancyAfter = occupancy + unique.length;

    await audit({
      actorId: session.user.id,
      action: "admin.class.import_students",
      targetType: "TrainingClass",
      targetId: id,
      metadata: {
        fileName: file.name,
        kind,
        totalRows: parsed.totalRows,
        imported: unique.length,
        duplicates: duplicates.length,
        invalid: parsed.invalid.length,
        department: trainingClass.department,
        className: trainingClass.name,
      },
      req,
    }).catch(() => {});

    return Response.json({
      ok: true,
      fileName: file.name,
      totalRows: parsed.totalRows,
      imported: inserted,
      importedCount: unique.length,
      duplicates: duplicates.slice(0, 100),
      duplicatesCount: duplicates.length,
      invalid: parsed.invalid.slice(0, 100),
      invalidCount: parsed.invalid.length,
      occupancy: occupancyAfter,
      capacity: trainingClass.capacity,
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}

interface ImportedStudentDTO {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  reference: string | null;
  source: string;
}
