/**
 * Invoice PDF generator (client-side, jsPDF).
 *
 * Shared by the candidate space (onglet Paiements) and the SuperAdmin
 * back-office (onglet Candidatures) so the exact same official invoice
 * layout is used everywhere.
 *
 * jsPDF core fonts are limited to Helvetica/WinAnsi: accents in labels are
 * fine, but we keep text ASCII-friendly the same way the dossier export does
 * (pdfSafe-style replacement) to avoid garbled glyphs.
 */

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatAmount } from "@/lib/format-currency";

export interface InvoicePdfData {
  /** e.g. FAC-2026-AB12CD — printed top-right. */
  invoiceNumber: string;
  /** ISO date the payment was validated (paidAt) — falls back to createdAt. */
  paidAt: string | null;
  createdAt?: string | null;
  /** Legacy combined display name — used only when firstName/lastName are absent. */
  candidateName: string;
  /** Candidate ("candidat") identity block. */
  candidateFirstName?: string | null;
  candidateLastName?: string | null;
  candidateEmail: string;
  candidatePhone?: string | null;
  /** Training centre (département) chosen by the candidate at registration. */
  trainingCenter?: string | null;
  /** Prestation line. */
  description: string;
  category?: string | null;
  amount: number;
  currency: string;
  /** Wave / Espèces / Orange Money / admin / local… */
  paymentMethod?: string | null;
}

const BRAND_GREEN: [number, number, number] = [20, 90, 50];
const NAVY: [number, number, number] = [23, 37, 64];

// ── Official issuer identity (block émetteur + pied de page) ───────────────
const ISSUER_NAME = "COORIZON";
const ISSUER_ADDRESS = "Sicap Liberté 4 N°5260, Dakar - Sénégal";
const ISSUER_PHONE = "71 090 70 70";
const ISSUER_EMAIL = "contact@coorizon.com";

// ── Site logo (converted to PNG through a canvas because the source file is
//    a progressive JPEG, which jsPDF cannot embed) ──────────────────────────
const LOGO_URL = "/coorizon-logo.jpg";
let logoDataUrlCache: string | null | undefined;

async function imageElementFromUrl(url: string): Promise<HTMLImageElement> {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) throw new Error(`logo fetch failed (${res.status})`);
  const blob = await res.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("logo read failed"));
    reader.readAsDataURL(blob);
  });
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("logo decode failed"));
    img.src = dataUrl;
  });
  return img;
}

/**
 * Load the COORIZON logo as a PNG data URL usable by jsPDF `addImage`.
 * The raw asset is a progressive JPEG — repainting it through a canvas
 * normalises it into a plain PNG jsPDF accepts. Cached after first load;
 * returns null when the logo is unavailable (invoice still renders).
 */
export async function loadCoorizonLogoDataUrl(): Promise<string | null> {
  if (logoDataUrlCache !== undefined) return logoDataUrlCache;
  logoDataUrlCache = null;
  try {
    const img = await imageElementFromUrl(LOGO_URL);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return logoDataUrlCache;
    ctx.drawImage(img, 0, 0);
    logoDataUrlCache = canvas.toDataURL("image/png");
  } catch {
    logoDataUrlCache = null;
  }
  return logoDataUrlCache;
}

/** jsPDF WinAnsi-safe text (same strategy as the dossier export). */
function pdfSafe(value: string | null | undefined): string {
  if (!value) return "-";
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00A0/g, " ")
    // Latin-1 supplement kept so "N°5260", "Téléphone", "Sénégal"… render.
    .replace(/[^\x00-\x7F\u00A0-\u00FF]/g, "");
}

export function paymentMethodLabel(provider: string | null | undefined): string {
  switch (provider) {
    case "wave":
      return "Wave";
    case "orange-money":
      return "Orange Money";
    case "cash":
      return "Espèces (bureau)";
    case "admin":
      return "Encaissé par l'administration";
    case "local":
      return "Paiement espèces";
    default:
      return provider ? pdfSafe(provider) : "-";
  }
}

function formatInvoiceDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function invoiceFilename(invoiceNumber: string | null | undefined): string {
  const safe = (invoiceNumber ?? "coorizon")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-");
  return `facture-${safe}.pdf`;
}

/** Build the official COORIZON invoice as a jsPDF document (A4). */
export function buildInvoicePdf(
  data: InvoicePdfData,
  logoDataUrl?: string | null
): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const right = pageWidth - margin;

  // ── Header ────────────────────────────────────────────────────────────
  let hasLogo = false;
  if (logoDataUrl) {
    try {
      const props = doc.getImageProperties(logoDataUrl);
      const height = 42;
      const width = Math.min(200, (props.width / props.height) * height);
      doc.addImage(logoDataUrl, "PNG", margin, 30, width, height);
      hasLogo = true;
    } catch {
      hasLogo = false;
    }
  }

  if (hasLogo) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(90, 90, 90);
    doc.text(
      "Formation en italien & accompagnement vers l'Italie",
      margin,
      86
    );
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(20);
    doc.setTextColor(...BRAND_GREEN);
    doc.text(ISSUER_NAME, margin, 56);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(90, 90, 90);
    doc.text(
      "Formation en italien & accompagnement vers l'Italie",
      margin,
      72
    );
  }

  // Invoice number + date block (top-right)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...NAVY);
  doc.text(pdfSafe(data.invoiceNumber || "-"), right, 52, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(
    `Date d'emission : ${formatInvoiceDate(data.paidAt ?? data.createdAt)}`,
    right,
    68,
    { align: "right" }
  );
  doc.text("Statut : PAYEE", right, 84, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...NAVY);
  doc.text("FACTURE", margin, 100);

  doc.setDrawColor(...BRAND_GREEN);
  doc.setLineWidth(1.2);
  doc.line(margin, 110, right, 110);

  // ── Candidate identity lines (nom, prénom, centre de formation) ───────
  const candidateLines: string[] = [];
  const firstName = data.candidateFirstName?.trim();
  const lastName = data.candidateLastName?.trim();
  if (firstName || lastName) {
    candidateLines.push(`Prénom : ${firstName || "-"}`);
    candidateLines.push(`Nom : ${lastName || "-"}`);
  } else {
    candidateLines.push(`Nom : ${data.candidateName || "-"}`);
  }
  if (data.trainingCenter?.trim()) {
    candidateLines.push(`Centre de formation : ${data.trainingCenter.trim()}`);
  }
  if (data.candidateEmail) {
    candidateLines.push(`Email : ${data.candidateEmail}`);
  }
  if (data.candidatePhone?.trim()) {
    candidateLines.push(`Téléphone : ${data.candidatePhone.trim()}`);
  }

  // ── Parties (emetteur / candidat) ─────────────────────────────────────
  type WithLastAutoTable = { lastAutoTable?: { finalY: number } };
  autoTable(doc, {
    startY: 126,
    styles: { font: "helvetica", fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: BRAND_GREEN, textColor: 255 },
    head: [["Emetteur", "Candidat"]],
    body: [
      [
        pdfSafe(
          `${ISSUER_NAME}\n${ISSUER_ADDRESS}\nTéléphone : ${ISSUER_PHONE}\nEmail : ${ISSUER_EMAIL}`
        ),
        pdfSafe(candidateLines.join("\n")),
      ],
    ],
    theme: "grid",
    columnStyles: { 0: { cellWidth: (pageWidth - margin * 2) / 2 } },
  });

  let y = ((doc as unknown as WithLastAutoTable).lastAutoTable?.finalY ?? 220) + 24;

  // ── Detail table ──────────────────────────────────────────────────────
  autoTable(doc, {
    startY: y,
    styles: { font: "helvetica", fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [40, 60, 90], textColor: 255 },
    head: [["Description", "Methode de paiement", "Montant"]],
    body: [
      [
        pdfSafe(data.description || "Prestation COORIZON"),
        paymentMethodLabel(data.paymentMethod),
        formatAmount(data.amount, data.currency),
      ],
    ],
    foot: [["Total paye", "", formatAmount(data.amount, data.currency)]],
    footStyles: {
      fillColor: [240, 247, 242],
      textColor: 20,
      fontStyle: "bold",
    },
    theme: "grid",
    columnStyles: { 2: { halign: "right" } },
  });

  y = ((doc as unknown as WithLastAutoTable).lastAutoTable?.finalY ?? y) + 30;

  // ── Mention ───────────────────────────────────────────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...BRAND_GREEN);
  doc.text("Paiement recu avec succes. Facture acquittee.", margin, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(130, 130, 130);
  doc.text(
    `Facture generee automatiquement par COORIZON le ${formatInvoiceDate(
      new Date().toISOString()
    )}. Ce document atteste du reglement de la prestation citee ci-dessus.`,
    margin,
    y + 16,
    { maxWidth: pageWidth - margin * 2 }
  );

  // ── Footer (identité complète de l'émetteur) ──────────────────────────
  const footerY = pageHeight - 44;
  doc.setDrawColor(...BRAND_GREEN);
  doc.setLineWidth(0.8);
  doc.line(margin, footerY, right, footerY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...BRAND_GREEN);
  doc.text(
    pdfSafe(`${ISSUER_NAME} - ${ISSUER_ADDRESS}`),
    pageWidth / 2,
    footerY + 14,
    { align: "center" }
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(110, 110, 110);
  doc.text(
    pdfSafe(
      `Téléphone : ${ISSUER_PHONE} - Email : ${ISSUER_EMAIL} - www.coorizon.com`
    ),
    pageWidth / 2,
    footerY + 26,
    { align: "center" }
  );

  return doc;
}
