import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { isAdmin } from "@/lib/permissions";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/admin/candidates/[id]
 *
 * Full candidate detail for the admin back-office (Candidature tab →
 * candidate detail dialog). Returns identity, the complete candidate
 * profile (birth date, training centre, desired job, …) and every
 * uploaded document (CV, passport, …) so the superadmin can review the
 * whole dossier from one place. Admin/SuperAdmin only.
 *
 * Response: { user, documents }
 */
export async function GET(
  _req: NextRequest,
  { params }: RouteParams
) {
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
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        createdAt: true,
        candidateProfile: {
          select: {
            nationality: true,
            residenceCountry: true,
            city: true,
            dateOfBirth: true,
            photoUrl: true,
            desiredJob: true,
            sector: true,
            educationLevel: true,
            profession: true,
            diplomas: true,
            experiences: true,
            skills: true,
            languages: true,
            italianLevel: true,
            department: true,
            preferredItalianRegion: true,
            availability: true,
            geographicMobility: true,
            completionPct: true,
          },
        },
        candidateDocuments: {
          select: {
            id: true,
            type: true,
            fileName: true,
            fileUrl: true,
            mimeType: true,
            sizeBytes: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!user) {
      return Response.json(
        { error: "Candidat introuvable." },
        { status: 404 }
      );
    }

    // Serialize dates for JSON transport.
    const documents = user.candidateDocuments.map((d) => ({
      ...d,
      createdAt: d.createdAt.toISOString(),
    }));
    const dateOfBirth = user.candidateProfile?.dateOfBirth
      ? user.candidateProfile.dateOfBirth.toISOString()
      : null;

    return Response.json({
      user: {
        ...user,
        candidateProfile: user.candidateProfile
          ? { ...user.candidateProfile, dateOfBirth }
          : null,
        documents,
      },
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
