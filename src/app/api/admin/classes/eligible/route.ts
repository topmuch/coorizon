import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { isAdmin } from "@/lib/permissions";
import { findForfaitService } from "@/lib/forfait";

/**
 * GET /api/admin/classes/eligible?department=Dakar
 *
 * Candidates whose Forfait Formation payment is VALIDATED (status "Paid")
 * and whose training centre (CandidateProfile.department) matches the
 * requested department — i.e. the candidates the administration can assign
 * to a class of this department.
 *
 * Every entry carries the candidate's current class (if any) so the UI can
 * show "currently assigned to …" and moving a candidate is possible.
 *
 * Returns: { candidates: [{ userId, firstName, lastName, email, phone,
 *            department, paidAt, invoiceNumber, currentClass }] }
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
      req.nextUrl.searchParams.get("department")?.trim() || "";

    const forfait = await findForfaitService();
    if (!forfait) {
      return Response.json({ candidates: [] });
    }

    const payments = await db.payment.findMany({
      where: {
        serviceId: forfait.id,
        status: "Paid",
        ...(department ? { user: { candidateProfile: { department } } } : {}),
      },
      select: {
        userId: true,
        paidAt: true,
        invoiceNumber: true,
        user: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            candidateProfile: {
              select: {
                department: true,
                trainingClass: { select: { id: true, name: true, department: true } },
              },
            },
          },
        },
      },
      orderBy: { paidAt: "desc" },
    });

    // One entry per candidate (latest paid payment wins).
    const byUser = new Map<string, (typeof payments)[number]>();
    for (const p of payments) {
      if (!byUser.has(p.userId)) byUser.set(p.userId, p);
    }

    const candidates = [...byUser.values()]
      .map((p) => ({
        userId: p.userId,
        firstName: p.user.firstName,
        lastName: p.user.lastName,
        email: p.user.email,
        phone: p.user.phone,
        department: p.user.candidateProfile?.department ?? null,
        paidAt: p.paidAt?.toISOString() ?? null,
        invoiceNumber: p.invoiceNumber,
        currentClass: p.user.candidateProfile?.trainingClass ?? null,
      }))
      .sort((a, b) => {
        const nameA = `${a.firstName ?? ""} ${a.lastName ?? ""}`.trim().toLowerCase();
        const nameB = `${b.firstName ?? ""} ${b.lastName ?? ""}`.trim().toLowerCase();
        return nameA.localeCompare(nameB, "fr");
      });

    return Response.json({ candidates });
  } catch (error) {
    return authErrorResponse(error);
  }
}
