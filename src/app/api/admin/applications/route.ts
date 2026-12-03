import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { isAdmin } from "@/lib/permissions";
import { findForfaitService } from "@/lib/forfait";
import type { ApplicationStatus } from "@prisma/client";

/**
 * GET /api/admin/applications
 *
 * Global applications list across all companies (admin back-office — LOT 5).
 *
 * The list MERGES two kinds of candidatures:
 *  - kind "offer":     classic job applications (Application table)
 *  - kind "formation": training candidatures = Forfait Formation payments
 *                      (Pending = demande en attente de paiement, Paid =
 *                      candidature formation PAYÉE). A candidate who
 *                      registers and pays the formation therefore appears
 *                      here automatically.
 *
 * Query params:
 *  - status:     filter by application status (ApplicationStatus) or the
 *                formation statuses "FormationPaid" / "FormationPending"
 *  - companyId:  filter by job offer's company id (offers only)
 *  - department: filter by candidate's training centre department (Senegal)
 *  - q:          free-text search on candidate firstName / lastName / email
 *  - page:       1-based page number (default 1)
 *  - pageSize:   items per page (default 20, capped to 100)
 *
 * Returns: { applications, total, page, pageSize }
 */

const OFFER_STATUSES: ApplicationStatus[] = [
  "Submitted",
  "Preselected",
  "Interview",
  "Offered",
  "Accepted",
  "Rejected",
  "Withdrawn",
];

const FORMATION_PAID = "FormationPaid";
const FORMATION_PENDING = "FormationPending";

const candidateSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  candidateProfile: {
    select: {
      desiredJob: true,
      sector: true,
      city: true,
      profession: true,
      department: true,
      preferredItalianRegion: true,
      educationLevel: true,
      italianLevel: true,
      trainingClass: { select: { id: true, name: true, department: true } },
    },
  },
} as const;

type CandidateShape = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  phone: string | null;
  candidateProfile: {
    desiredJob: string | null;
    sector: string | null;
    city: string | null;
    profession: string | null;
    department: string | null;
    preferredItalianRegion: string | null;
    educationLevel: string | null;
    italianLevel: string | null;
    trainingClass: { id: string; name: string; department: string } | null;
  } | null;
};

type MergedItem = {
  id: string;
  candidateId: string;
  jobOfferId: string;
  kind: "offer" | "formation";
  status: ApplicationStatus | typeof FORMATION_PAID | typeof FORMATION_PENDING;
  coverLetter: string | null;
  recruiterNote: string | null;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  candidate: CandidateShape;
  jobOffer: {
    id: string;
    title: string;
    city: string | null;
    company: { id: string; legalName: string };
  };
  payment: {
    amount: number;
    currency: string;
    paidAt: string | null;
    invoiceNumber: string | null;
  } | null;
};

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    if (!isAdmin(session.user.role)) {
      return Response.json(
        { error: "Accès réservé aux administrateurs." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status");
    const companyIdParam = searchParams.get("companyId");
    const departmentParam = searchParams.get("department")?.trim() ?? "";
    const qParam = searchParams.get("q");
    const pageParam = searchParams.get("page");
    const pageSizeParam = searchParams.get("pageSize");

    const page = Math.max(1, Number(pageParam) || 1);
    const pageSize = Math.max(1, Math.min(100, Number(pageSizeParam) || 20));

    // Resolve the requested status filter (offer statuses or formation ones).
    const status =
      statusParam && (OFFER_STATUSES.includes(statusParam as ApplicationStatus) || statusParam === FORMATION_PAID || statusParam === FORMATION_PENDING)
        ? statusParam
        : undefined;

    const wantOffers = !status || (status !== FORMATION_PAID && status !== FORMATION_PENDING);
    const wantFormations = !status || status === FORMATION_PAID || status === FORMATION_PENDING;
    const paymentStatuses: Array<"Pending" | "Paid"> =
      status === FORMATION_PAID
        ? ["Paid"]
        : status === FORMATION_PENDING
          ? ["Pending"]
          : ["Pending", "Paid"];

    const companyId =
      typeof companyIdParam === "string" && companyIdParam.trim().length > 0
        ? companyIdParam.trim()
        : undefined;

    const q =
      typeof qParam === "string" && qParam.trim().length > 0
        ? qParam.trim()
        : undefined;

    // Candidate-scoped filters shared by both queries.
    const candidateFilter: {
      candidateProfile?: { department: string };
      OR?: Array<{
        firstName?: { contains: string };
        lastName?: { contains: string };
        email?: { contains: string };
      }>;
    } = {};
    if (departmentParam) {
      candidateFilter.candidateProfile = { department: departmentParam };
    }
    if (q) {
      candidateFilter.OR = [
        { firstName: { contains: q } },
        { lastName: { contains: q } },
        { email: { contains: q } },
      ];
    }

    const [offerItems, formationItems] = await Promise.all([
      wantOffers
        ? db.application
            .findMany({
              where: {
                ...(status ? { status: status as ApplicationStatus } : {}),
                ...(companyId ? { jobOffer: { companyId } } : {}),
                ...(Object.keys(candidateFilter).length > 0
                  ? { candidate: candidateFilter }
                  : {}),
              },
              include: {
                candidate: { select: candidateSelect },
                jobOffer: {
                  select: {
                    id: true,
                    title: true,
                    city: true,
                    company: { select: { id: true, legalName: true } },
                  },
                },
              },
              orderBy: { createdAt: "desc" },
            })
            .then((rows) =>
              rows.map<MergedItem>((a) => ({
                id: a.id,
                candidateId: a.candidateId,
                jobOfferId: a.jobOfferId,
                kind: "offer",
                status: a.status,
                coverLetter: a.coverLetter,
                recruiterNote: a.recruiterNote,
                rejectionReason: a.rejectionReason,
                createdAt: a.createdAt,
                updatedAt: a.updatedAt,
                candidate: a.candidate,
                jobOffer: a.jobOffer,
                payment: null,
              }))
            )
        : Promise.resolve<MergedItem[]>([]),
      wantFormations
        ? (async () => {
            const forfaitService = await findForfaitService();
            if (!forfaitService) return [] as MergedItem[];
            const payments = await db.payment.findMany({
              where: {
                serviceId: forfaitService.id,
                status: { in: paymentStatuses },
                ...(Object.keys(candidateFilter).length > 0
                  ? { user: candidateFilter }
                  : {}),
              },
              include: { user: { select: candidateSelect } },
              orderBy: { createdAt: "desc" },
            });
            return payments.map<MergedItem>((p) => ({
              id: p.id,
              candidateId: p.userId,
              jobOfferId: p.serviceId ?? "forfait",
              kind: "formation",
              status: p.status === "Paid" ? FORMATION_PAID : FORMATION_PENDING,
              coverLetter: null,
              recruiterNote: null,
              rejectionReason: null,
              createdAt: p.createdAt,
              updatedAt: p.updatedAt,
              candidate: p.user,
              jobOffer: {
                id: p.serviceId ?? "forfait",
                title: "Forfait Formation — inscription & formation en italien",
                city: null,
                company: { id: "coorizon", legalName: "COORIZON (formation)" },
              },
              payment: {
                amount: p.amount,
                currency: p.currency,
                paidAt: p.paidAt ? p.paidAt.toISOString() : null,
                invoiceNumber: p.invoiceNumber,
                provider: p.provider,
              },
            }));
          })()
        : Promise.resolve<MergedItem[]>([]),
    ]);

    // Merge both kinds, newest first, then paginate in memory.
    const merged = [...offerItems, ...formationItems].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );
    const total = merged.length;
    const paged = merged
      .slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize)
      .map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
      }));

    return Response.json({ applications: paged, total, page, pageSize });
  } catch (error) {
    return authErrorResponse(error);
  }
}
