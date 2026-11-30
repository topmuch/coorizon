import { NextRequest } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { db } from "@/lib/db";
import { requireSession, authErrorResponse } from "@/lib/auth/session";
import { isAdmin } from "@/lib/permissions";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/admin/documents/[id]/download
 *
 * Serves the binary content of a candidate document to an administrator
 * (SuperAdmin/Admin back-office — candidate detail dialog).
 *
 * This endpoint is PROTECTED: only admins may call it, whatever the
 * owning candidate. Candidates keep using their own restricted route
 * (/api/candidate/documents/[id]/download).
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
    const doc = await db.candidateDocument.findUnique({ where: { id } });

    if (!doc) {
      return Response.json(
        { error: "Document introuvable." },
        { status: 404 }
      );
    }

    const abs = path.join(process.cwd(), doc.fileUrl);
    let buffer: Buffer;
    try {
      buffer = await fs.readFile(abs);
    } catch {
      return Response.json(
        { error: "Fichier introuvable sur le serveur." },
        { status: 404 }
      );
    }

    // Escape any double-quote in the file name for a safe Content-Disposition.
    const safeName = doc.fileName.replace(/"/g, "'");
    const mime = doc.mimeType || "application/octet-stream";

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
