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
  /** Candidate ("candidat") identity block. */
  candidateName: string;
  candidateEmail: string;
  candidatePhone?: string | null;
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

/** jsPDF WinAnsi-safe text (same strategy as the dossier export). */
function pdfSafe(value: string | null | undefined): string {
  if (!value) return "-";
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x00-\x7F\u00C0-\u00FF]/g, "");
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
      return "Paiement local";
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
export function buildInvoicePdf(data: InvoicePdfData): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  const right = pageWidth - margin;

  // ── Header ────────────────────────────────────────────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(...BRAND_GREEN);
  doc.text("COORIZON", margin, 56);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90, 90, 90);
  doc.text("Formation en italien & accompagnement vers l'Italie", margin, 72);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...NAVY);
  doc.text("FACTURE", margin, 96);

  // Invoice number + date block (top-right)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(pdfSafe(data.invoiceNumber || "-"), right, 56, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(
    `Date d'emission : ${formatInvoiceDate(data.paidAt ?? data.createdAt)}`,
    right,
    72,
    { align: "right" }
  );
  doc.text("Statut : PAYEE", right, 86, { align: "right" });

  doc.setDrawColor(...BRAND_GREEN);
  doc.setLineWidth(1.2);
  doc.line(margin, 106, right, 106);

  // ── Parties (emetteur / candidat) ─────────────────────────────────────
  type WithLastAutoTable = { lastAutoTable?: { finalY: number } };
  autoTable(doc, {
    startY: 122,
    styles: { font: "helvetica", fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: BRAND_GREEN, textColor: 255 },
    head: [["Emetteur", "Candidat"]],
    body: [
      [
        "COORIZON\nService formation & mobilite\nDakar, Senegal\nTel : 71 090 70 70",
        pdfSafe(
          `${data.candidateName}\n${data.candidateEmail}${
            data.candidatePhone ? `\nTel : ${data.candidatePhone}` : ""
          }`
        ),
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
  doc.text(
    "COORIZON - contact@coorizon.com - 71 090 70 70",
    margin,
    doc.internal.pageSize.getHeight() - 30
  );

  return doc;
}
