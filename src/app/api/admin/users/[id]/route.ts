import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { isAdmin, isSuperAdmin, ROLES } from "@/lib/permissions";
import type { Role } from "@/lib/permissions";
import { audit } from "@/lib/auth/audit";
import {
  hashPassword,
  validateEmail,
  validatePasswordPolicy,
} from "@/lib/auth/password";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * Valid user statuses (mirrors the Prisma UserStatus enum).
 */
const VALID_STATUSES = ["Active", "Pending", "Suspended", "Deactivated"] as const;
type ValidStatus = (typeof VALID_STATUSES)[number];

const STATUS_SET = new Set<string>(VALID_STATUSES);
const ROLE_SET = new Set<string>([
  ROLES.Candidate,
  ROLES.Recruiter,
  ROLES.Trainer,
  ROLES.RecruitmentAgent,
  ROLES.ImmigrationAgent,
  ROLES.Admin,
  ROLES.SuperAdmin,
]);

/**
 * GET /api/admin/users/[id]
 *
 * Fetch a single user's full details (profile, related counts, recent audit
 * entries targeting this user). Admin/SuperAdmin only.
 *
 * Response: { user, counts, auditTrail }
 */
export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await requireSession();
    if (!isAdmin(session.user.role)) {
      return Response.json(
        { error: "Accès réservé aux administrateurs." },
        { status: 403 }
      );
    }

    const { id } = await params;

    const user = await db.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        firstName: true,
        lastName: true,
        phone: true,
        isActive: true,
        emailVerified: true,
        preferredLang: true,
        createdAt: true,
        updatedAt: true,
        lastLoginAt: true,
        candidateProfile: {
          select: {
            id: true,
            nationality: true,
            residenceCountry: true,
            city: true,
            dateOfBirth: true,
            desiredJob: true,
            sector: true,
            profession: true,
            department: true,
            preferredItalianRegion: true,
            educationLevel: true,
            italianLevel: true,
            languages: true,
            availability: true,
            completionPct: true,
          },
        },
        recruiterProfile: {
          select: {
            id: true,
            jobTitle: true,
            responsibleName: true,
            company: {
              select: {
                id: true,
                legalName: true,
                status: true,
                city: true,
                sector: true,
              },
            },
          },
        },
        trainerProfile: {
          select: { id: true, bio: true, specialties: true, isActive: true },
        },
        _count: {
          select: {
            applications: true,
            candidateDocuments: true,
            enrollments: true,
            examAttempts: true,
            certificates: true,
            jobOffers: true,
            interviewsAsRecruiter: true,
            interviewsAsCandidate: true,
            coursesCreated: true,
            immigrationCasesAsAgent: true,
            immigrationCasesAsCandidate: true,
            payments: true,
            messagesSent: true,
            notifications: true,
          },
        },
      },
    });

    if (!user) {
      return Response.json({ error: "Utilisateur introuvable." }, { status: 404 });
    }

    // Recent audit entries targeting this user (mini audit trail).
    const auditTrail = await db.auditLog.findMany({
      where: {
        OR: [
          { targetType: "User", targetId: id },
          { actorId: id },
        ],
      },
      select: {
        id: true,
        action: true,
        targetType: true,
        targetId: true,
        ipAddress: true,
        createdAt: true,
        actor: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    return Response.json({ user, counts: user._count, auditTrail });
  } catch (error) {
    return authErrorResponse(error);
  }
}

interface UpdateBody {
  status?: unknown;
  role?: unknown;
  firstName?: unknown;
  lastName?: unknown;
  phone?: unknown;
  email?: unknown;
  /** New plaintext password (optional — superadmin reset). */
  password?: unknown;
  /** Interface language: "fr" | "it". */
  preferredLang?: unknown;
  // ── Candidate cursus (CandidateProfile) — only applied to Candidate accounts ──
  /** YYYY-MM-DD or null. */
  dateOfBirth?: unknown;
  nationality?: unknown;
  residenceCountry?: unknown;
  city?: unknown;
  profession?: unknown;
  desiredJob?: unknown;
  sector?: unknown;
  educationLevel?: unknown;
  /** Centre de formation (département du Sénégal). */
  department?: unknown;
  preferredItalianRegion?: unknown;
  /** Free text, e.g. "Wolof, Français, Italien". */
  languages?: unknown;
  /** "A1".."C2" or null (aucun). */
  italianLevel?: unknown;
  availability?: unknown;
}

/** Candidate cursus keys accepted in the PUT body. */
const CURSUS_KEYS = [
  "dateOfBirth",
  "nationality",
  "residenceCountry",
  "city",
  "profession",
  "desiredJob",
  "sector",
  "educationLevel",
  "department",
  "preferredItalianRegion",
  "languages",
  "italianLevel",
  "availability",
] as const;

const ITALIAN_LEVELS = new Set(["A1", "A2", "B1", "B2", "C1", "C2"]);
const LANGS = new Set(["fr", "it"]);

/**
 * PUT /api/admin/users/[id]
 *
 * Update a user's status or role. Admin/SuperAdmin only, with additional
 * constraints enforced below (SuperAdmin-only for role changes, no suspending
 * SuperAdmins, no demoting the only SuperAdmin).
 *
 * Body: { status?, role? }
 */
export async function PUT(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await requireSession();
    if (!isAdmin(session.user.role)) {
      return Response.json(
        { error: "Accès réservé aux administrateurs." },
        { status: 403 }
      );
    }

    const { id } = await params;

    let body: UpdateBody;
    try {
      body = (await req.json()) as UpdateBody;
    } catch {
      return Response.json(
        { error: "Corps de requête invalide." },
        { status: 400 }
      );
    }

    const desiredStatus =
      typeof body.status === "string" && body.status.length > 0
        ? body.status
        : undefined;
    const desiredRole =
      typeof body.role === "string" && body.role.length > 0
        ? body.role
        : undefined;

    // Profile fields (optional — only updated when provided).
    const desiredFirstName =
      typeof body.firstName === "string" && body.firstName.trim().length > 0
        ? body.firstName.trim()
        : undefined;
    const desiredLastName =
      typeof body.lastName === "string" && body.lastName.trim().length > 0
        ? body.lastName.trim()
        : undefined;
    const desiredPhone =
      typeof body.phone === "string" ? body.phone.trim() : undefined;
    const desiredEmail =
      typeof body.email === "string" && body.email.trim().length > 0
        ? body.email.trim().toLowerCase()
        : undefined;
    const desiredPassword =
      typeof body.password === "string" && body.password.length > 0
        ? body.password
        : undefined;

    // Interface language ("fr" | "it").
    const desiredPreferredLang =
      typeof body.preferredLang === "string" && body.preferredLang.length > 0
        ? body.preferredLang
        : undefined;

    // Candidate cursus: keys explicitly present in the body are applied
    // (null / empty string clears the field).
    const cursusPayload: Record<string, string | null> = {};
    for (const key of CURSUS_KEYS) {
      if (!(key in body)) continue;
      const v = (body as Record<string, unknown>)[key];
      if (v === null || v === undefined) {
        cursusPayload[key] = null;
      } else if (typeof v === "string") {
        const trimmed = v.trim();
        cursusPayload[key] = trimmed.length > 0 ? trimmed : null;
      }
    }
    // Keep desiredJob in sync with profession (mirrors the registration form).
    if ("profession" in cursusPayload && !("desiredJob" in cursusPayload)) {
      cursusPayload.desiredJob = cursusPayload.profession;
    }
    const hasCursusUpdate = Object.keys(cursusPayload).length > 0;

    if (
      !desiredStatus &&
      !desiredRole &&
      !desiredFirstName &&
      !desiredLastName &&
      !desiredPhone &&
      !desiredEmail &&
      !desiredPassword &&
      !desiredPreferredLang &&
      !hasCursusUpdate
    ) {
      return Response.json(
        { error: "Aucun champ à mettre à jour (status, role ou profil)." },
        { status: 400 }
      );
    }

    // Validate email + password policy when provided.
    if (desiredEmail) {
      const emailErr = validateEmail(desiredEmail);
      if (emailErr) {
        return Response.json({ error: emailErr }, { status: 400 });
      }
    }
    if (desiredPassword) {
      const pwdErr = validatePasswordPolicy(desiredPassword);
      if (pwdErr) {
        return Response.json({ error: pwdErr }, { status: 400 });
      }
    }
    if (desiredPreferredLang && !LANGS.has(desiredPreferredLang)) {
      return Response.json(
        { error: `Langue préférée invalide : ${desiredPreferredLang}.` },
        { status: 400 }
      );
    }
    if (hasCursusUpdate) {
      if (cursusPayload.dateOfBirth) {
        const d = new Date(cursusPayload.dateOfBirth);
        if (Number.isNaN(d.getTime())) {
          return Response.json(
            { error: "Date de naissance invalide." },
            { status: 400 }
          );
        }
      }
      if (
        cursusPayload.italianLevel &&
        !ITALIAN_LEVELS.has(cursusPayload.italianLevel)
      ) {
        return Response.json(
          {
            error: `Niveau d'italien invalide : ${cursusPayload.italianLevel}.`,
          },
          { status: 400 }
        );
      }
    }

    // Validate the provided values against the enums.
    if (desiredStatus && !STATUS_SET.has(desiredStatus)) {
      return Response.json(
        { error: `Statut invalide : ${desiredStatus}.` },
        { status: 400 }
      );
    }
    if (desiredRole && !ROLE_SET.has(desiredRole)) {
      return Response.json(
        { error: `Rôle invalide : ${desiredRole}.` },
        { status: 400 }
      );
    }

    const target = await db.user.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
        status: true,
        isActive: true,
        email: true,
        preferredLang: true,
      },
    });

    if (!target) {
      return Response.json(
        { error: "Utilisateur introuvable." },
        { status: 404 }
      );
    }

    // Cursus fields only apply to Candidate accounts.
    if (hasCursusUpdate && target.role !== ROLES.Candidate) {
      return Response.json(
        { error: "Le cursus ne s'applique qu'aux comptes candidats." },
        { status: 400 }
      );
    }

    // Email change: enforce uniqueness (excluding the current user).
    if (desiredEmail && desiredEmail !== target.email) {
      const existing = await db.user.findUnique({
        where: { email: desiredEmail },
        select: { id: true },
      });
      if (existing) {
        return Response.json(
          { error: "Un compte existe déjà avec cette adresse email." },
          { status: 409 }
        );
      }
    }

    const actorRole = session.user.role as Role;
    const isActorSuperAdmin = actorRole === ROLES.SuperAdmin;

    const updateData: Prisma.UserUpdateInput = {};
    const auditMeta: Record<string, unknown> = {};

    // ─── Role change ──────────────────────────────────────────────────────
    if (desiredRole && desiredRole !== target.role) {
      // Only SuperAdmin can change roles.
      if (!isActorSuperAdmin) {
        return Response.json(
          {
            error:
              "Seul un super administrateur peut modifier le rôle d'un utilisateur.",
          },
          { status: 403 }
        );
      }

      // Prevent lockout: cannot change the role of the only SuperAdmin.
      if (target.role === ROLES.SuperAdmin) {
        const superAdminCount = await db.user.count({
          where: { role: ROLES.SuperAdmin },
        });
        if (superAdminCount <= 1) {
          return Response.json(
            {
              error:
                "Impossible de modifier le rôle de l'unique super administrateur (risque de verrouillage).",
            },
            { status: 400 }
          );
        }
      }

      // Setting a new SuperAdmin is implicitly allowed here because the actor
      // is already SuperAdmin (the only role permitted to reach this branch).
      updateData.role = desiredRole as Role;
      auditMeta.role = desiredRole;
    }

    // ─── Status change ────────────────────────────────────────────────────
    if (desiredStatus && desiredStatus !== target.status) {
      const next = desiredStatus as ValidStatus;

      // Cannot suspend a SuperAdmin.
      if (
        next === "Suspended" &&
        target.role === ROLES.SuperAdmin
      ) {
        return Response.json(
          {
            error:
              "Impossible de suspendre un super administrateur.",
          },
          { status: 403 }
        );
      }

      updateData.status = next;
      // Mirror isActive: Suspended/Deactivated → false, Active → true.
      if (next === "Suspended" || next === "Deactivated") {
        updateData.isActive = false;
      } else if (next === "Active") {
        updateData.isActive = true;
      }
      auditMeta.status = next;
    }

    // ─── Profile fields (name, phone, email, password) ────────────────────
    const profileMeta: Record<string, string> = {};
    if (desiredFirstName) {
      updateData.firstName = desiredFirstName;
      profileMeta.firstName = desiredFirstName;
    }
    if (desiredLastName) {
      updateData.lastName = desiredLastName;
      profileMeta.lastName = desiredLastName;
    }
    if (desiredPhone !== undefined) {
      updateData.phone = desiredPhone || null;
      profileMeta.phone = desiredPhone || "(vidé)";
    }
    if (desiredEmail && desiredEmail !== target.email) {
      updateData.email = desiredEmail;
      profileMeta.email = desiredEmail;
    }
    if (desiredPreferredLang && desiredPreferredLang !== target.preferredLang) {
      updateData.preferredLang = desiredPreferredLang;
      profileMeta.preferredLang = desiredPreferredLang;
    }
    if (desiredPassword) {
      updateData.passwordHash = await hashPassword(desiredPassword);
      profileMeta.password = "(réinitialisé)";
    }
    if (Object.keys(profileMeta).length > 0) {
      auditMeta.profile = profileMeta;
    }

    // ─── Candidate cursus (CandidateProfile upsert) ─────────────────────
    const cursusData: Record<string, unknown> = {};
    const cursusMeta: Record<string, unknown> = {};
    if (hasCursusUpdate) {
      for (const [k, v] of Object.entries(cursusPayload)) {
        if (k === "dateOfBirth") {
          cursusData.dateOfBirth = v ? new Date(v) : null;
          cursusMeta.dateOfBirth = v ?? "(vidé)";
        } else {
          cursusData[k] = v;
          cursusMeta[k] = v ?? "(vidé)";
        }
      }
      auditMeta.cursus = cursusMeta;
    }

    const updated = await db.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id },
        data: updateData,
        select: {
          id: true,
          email: true,
          role: true,
          status: true,
          firstName: true,
          lastName: true,
          phone: true,
          isActive: true,
          createdAt: true,
          lastLoginAt: true,
        },
      });
      if (hasCursusUpdate) {
        await tx.candidateProfile.upsert({
          where: { userId: id },
          update: cursusData as Prisma.CandidateProfileUpdateInput,
          create: {
            userId: id,
            ...cursusData,
          } as Prisma.CandidateProfileUncheckedCreateInput,
        });
      }
      return u;
    });

    await audit({
      actorId: session.user.id,
      action: "admin.user.update",
      targetType: "User",
      targetId: id,
      metadata: auditMeta,
      req,
    });

    return Response.json({ user: updated }, { status: 200 });
  } catch (error) {
    return authErrorResponse(error);
  }
}

/**
 * DELETE /api/admin/users/[id]
 *
 * Permanently delete a user and all their owned data (profiles, documents,
 * applications, enrollments, exam attempts, certificates, immigration cases,
 * messages, notifications, payments — handled by database cascades).
 *
 * Guards:
 *  - cannot delete your own account;
 *  - SuperAdmin accounts can only be deleted by a SuperAdmin;
 *  - the last SuperAdmin cannot be deleted.
 *
 * Required non-cascade references (job offers author, application history
 * author, video uploads) are reassigned to the acting admin so nothing is lost.
 */
export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    const session = await requireSession();
    if (!isAdmin(session.user.role)) {
      return Response.json({ error: "Accès réservé aux administrateurs." }, { status: 403 });
    }

    const { id } = await params;

    if (id === session.user.id) {
      return Response.json(
        { error: "Vous ne pouvez pas supprimer votre propre compte." },
        { status: 400 }
      );
    }

    const target = await db.user.findUnique({ where: { id }, select: { id: true, role: true, email: true } });
    if (!target) {
      return Response.json({ error: "Utilisateur introuvable." }, { status: 404 });
    }

    if (target.role === ROLES.SuperAdmin) {
      if (!isSuperAdmin(session.user.role)) {
        return Response.json(
          { error: "Seul un SuperAdmin peut supprimer un compte SuperAdmin." },
          { status: 403 }
        );
      }
      const superAdminCount = await db.user.count({ where: { role: ROLES.SuperAdmin } });
      if (superAdminCount <= 1) {
        return Response.json(
          { error: "Impossible de supprimer le dernier SuperAdmin de la plateforme." },
          { status: 400 }
        );
      }
    }

    await db.$transaction([
      // Interviews where the user is candidate or recruiter (required FK otherwise blocks deletion)
      db.interview.deleteMany({
        where: { OR: [{ candidateId: id }, { recruiterId: id }] },
      }),
      // Required FK references preserved by reassigning to the acting admin
      db.applicationHistory.updateMany({
        where: { changedById: id },
        data: { changedById: session.user.id },
      }),
      db.jobOffer.updateMany({
        where: { createdById: id },
        data: { createdById: session.user.id },
      }),
      db.videoResource.updateMany({
        where: { uploadedById: id },
        data: { uploadedById: session.user.id },
      }),
      db.videoAssignment.deleteMany({ where: { assignedById: id } }),
      db.user.delete({ where: { id } }),
    ]);

    await audit({
      actorId: session.user.id,
      action: "admin.user.delete",
      targetType: "User",
      targetId: id,
      metadata: { email: target.email, role: target.role },
      req,
    });

    return Response.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
