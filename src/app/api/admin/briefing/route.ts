import { NextRequest } from "next/server";
import { z } from "zod";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { isSuperAdmin } from "@/lib/permissions";
import { collectBriefingData, isBriefingType, BRIEFING_LABELS } from "@/lib/briefing-data";
import { generateNarrative } from "@/lib/briefing-ai";
import { buildBriefingEmail } from "@/lib/briefing-email";
import { runBriefing } from "@/lib/briefing-scheduler";

/**
 * Briefing test/preview API — SuperAdmin ONLY.
 *
 * GET  /api/admin/briefing?type=daily-morning
 *      → preview: collected data + AI narrative + email subject/text/html
 *        (nothing is sent, nothing is recorded in BriefingLog).
 *
 * POST /api/admin/briefing  { type: "daily-morning", force?: boolean }
 *      → builds and SENDS the briefing right now to every active SuperAdmin
 *        plus the supplementary email configured in
 *        Paramètres > Emails & notifications (same path as the cron).
 *        `force: true` re-sends even if the period was already sent
 *        (anti-duplicate bypass for tests).
 */

const postSchema = z.object({
  type: z.string(),
  force: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    if (!isSuperAdmin(session.user.role)) {
      return Response.json({ error: "Accès refusé." }, { status: 403 });
    }

    const type = req.nextUrl.searchParams.get("type") ?? "";
    if (!isBriefingType(type)) {
      return Response.json(
        {
          error:
            "Paramètre « type » invalide. Valeurs : daily-morning | daily-evening | weekly | monthly.",
        },
        { status: 400 }
      );
    }

    const data = await collectBriefingData(type);
    const narrative = await generateNarrative(data);
    const email = buildBriefingEmail(data, narrative);

    return Response.json({
      type,
      typeLabel: BRIEFING_LABELS[type],
      periodLabel: data.periodLabel,
      window: { from: data.from, to: data.to },
      subject: email.subject,
      text: email.text,
      html: email.html,
      narrative,
      data,
    });
  } catch (e) {
    return authErrorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    if (!isSuperAdmin(session.user.role)) {
      return Response.json({ error: "Accès refusé." }, { status: 403 });
    }

    const body = postSchema.safeParse(await req.json().catch(() => null));
    if (!body.success || !isBriefingType(body.data.type)) {
      return Response.json(
        {
          error:
            "Corps invalide. Attendu : { type: \"daily-morning\" | \"daily-evening\" | \"weekly\" | \"monthly\", force?: boolean }.",
        },
        { status: 400 }
      );
    }

    const result = await runBriefing(body.data.type, { force: body.data.force });
    return Response.json(result, { status: result.ok ? 200 : 500 });
  } catch (e) {
    return authErrorResponse(e);
  }
}
