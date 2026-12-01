import { formatAmount } from "@/lib/format-currency";
import {
  providerLabel,
  type BriefingData,
  type PersonRow,
} from "@/lib/briefing-data";
import type { BriefingNarrative } from "@/lib/briefing-ai";

/**
 * Email builder for the scheduled briefings (SuperAdmin only).
 * Produces subject, plain-text body and a mobile-friendly HTML body
 * (inline styles only — email clients strip <style> blocks).
 */

export interface BriefingEmail {
  subject: string;
  text: string;
  html: string;
}

function fmtDate(iso: string, withTime = false): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  if (!withTime) return date;
  return `${date} ${d.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })}`;
}

function subjectFor(d: BriefingData): string {
  switch (d.type) {
    case "daily-morning":
      return `COORIZON — Briefing du matin · ${fmtDate(d.generatedAt)}`;
    case "daily-evening":
      return `COORIZON — Briefing du soir · ${fmtDate(d.generatedAt)}`;
    case "weekly":
      return `COORIZON — Bilan hebdomadaire · ${fmtDate(d.from)} → ${fmtDate(d.to)}`;
    case "monthly":
      return `COORIZON — Bilan mensuel · ${new Date(d.from).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" })}`;
  }
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ─── HTML helpers (inline styles, 640px table layout) ──────────────────────

const NAVY = "#0f2a43";
const GREEN = "#1e8236";
const RED = "#c0392b";
const AMBER = "#b45309";
const MUTED = "#64748b";

function sectionTitle(text: string, color: string = NAVY): string {
  return `<tr><td style="padding:22px 24px 10px 24px;"><h2 style="margin:0;font-size:15px;font-weight:700;color:${color};text-transform:uppercase;letter-spacing:0.4px;">${esc(
    text
  )}</h2></td></tr>`;
}

function kpiGrid(cells: Array<{ value: string; label: string; color?: string }>): string {
  const tds = cells
    .map(
      (c) =>
        `<td width="25%" style="padding:6px;"><table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;"><tr><td style="padding:12px 8px;text-align:center;"><div style="font-size:20px;font-weight:800;color:${c.color ?? NAVY};">${esc(c.value)}</div><div style="font-size:10px;color:${MUTED};margin-top:3px;line-height:1.3;">${esc(c.label)}</div></td></tr></table></td>`
    )
    .join("");
  return `<tr><td style="padding:6px 24px 4px 24px;"><table role="presentation" width="100%" style="border-collapse:collapse;"><tr>${tds}</tr></table></td></tr>`;
}

interface TableCol {
  header: string;
  width?: string;
}

function rowTable(
  cols: TableCol[],
  rows: Array<Array<{ text: string; color?: string; bold?: boolean }>>
): string {
  const ths = cols
    .map(
      (c) =>
        `<th align="left" style="padding:8px 10px;font-size:10px;text-transform:uppercase;letter-spacing:0.4px;color:${MUTED};border-bottom:2px solid #e2e8f0;${c.width ? `width:${c.width};` : ""}">${esc(c.header)}</th>`
    )
    .join("");
  const trs = rows
    .map(
      (cells, i) =>
        `<tr style="background:${i % 2 === 0 ? "#ffffff" : "#f8fafc"};">${cells
          .map(
            (c) =>
              `<td style="padding:9px 10px;font-size:12px;color:${c.color ?? "#1e293b"};border-bottom:1px solid #eef2f7;${c.bold ? "font-weight:700;" : ""}">${c.text}</td>`
          )
          .join("")}</tr>`
    )
    .join("");
  return `<table role="presentation" width="100%" style="border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
}

function emptyBox(text: string, color: string = GREEN): string {
  return `<table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:8px;"><tr><td style="padding:12px 14px;font-size:12px;color:${color};">${esc(text)}</td></tr></table>`;
}

function unpaidStateCell(p: PersonRow): { text: string; color: string } {
  if (p.paymentState === "pending") {
    return {
      text: `Demande en attente — ${providerLabel(p.provider)}${
        p.scheduledAt ? ` (RDV ${fmtDate(p.scheduledAt, true)})` : ""
      }`,
      color: AMBER,
    };
  }
  return { text: "Aucun paiement demandé", color: MUTED };
}

function candidatesTable(rows: PersonRow[], limit: number): string {
  const shown = rows.slice(0, limit);
  const trs = shown.map((p) => {
    const st = unpaidStateCell(p);
    return [
      { text: esc(p.name), bold: true },
      { text: esc(p.phone ?? "—") },
      { text: esc(p.department ?? "—") },
      { text: esc(p.profession ?? "—") },
      { text: `${p.daysWaiting} j`, color: p.daysWaiting > 7 ? RED : undefined, bold: p.daysWaiting > 7 },
      { text: esc(st.text), color: st.color },
    ];
  });
  const html = rowTable(
    [
      { header: "Candidat", width: "22%" },
      { header: "Téléphone", width: "16%" },
      { header: "Centre", width: "18%" },
      { header: "Métier", width: "18%" },
      { header: "Attente", width: "8%" },
      { header: "Statut paiement", width: "18%" },
    ],
    trs
  );
  const rest = rows.length - shown.length;
  return `${html}${
    rest > 0
      ? `<p style="margin:8px 2px 0 2px;font-size:11px;color:${MUTED};">… et ${rest} autre(s) — liste complète dans le back-office, onglet Utilisateurs / Paiements.</p>`
      : ""
  }`;
}

/** Build subject + text + html for a briefing. */
export function buildBriefingEmail(
  d: BriefingData,
  ai: BriefingNarrative
): BriefingEmail {
  const subject = subjectFor(d);

  // ─── Plain text ──────────────────────────────────────────────────────────
  const textLines: string[] = [
    `${d.typeLabel.toUpperCase()}`,
    d.periodLabel,
    "",
    "SYNTHÈSE (IA) :",
    ai.summary,
    "",
    "CONSTATS :",
    ...ai.constats.map((c) => `- ${c}`),
    "",
    "RECOMMANDATIONS :",
    ...ai.recommandations.map((c) => `- ${c}`),
    "",
    "CHIFFRES CLÉS :",
    `- Nouvelles inscriptions : ${d.newCandidatesCount}`,
    `- Paiements encaissés : ${d.paidCount} (${formatAmount(d.paidTotal, d.paidCurrency)})`,
    `- Inscriptions non payées : ${d.unpaidCount} (${d.unpaidNoPaymentCount} sans demande + ${d.unpaidPendingCount} en attente) — ${formatAmount(d.unpaidTotalDue, d.unpaidCurrency)} dormants`,
  ];
  if (d.cashAppointments.length > 0) {
    textLines.push(`- ${d.cashAppointmentsLabel} : ${d.cashAppointments.length}`);
    for (const a of d.cashAppointments) {
      textLines.push(
        `    ${a.name} — ${fmtDate(a.scheduledAt, true)} — ${a.phone ?? "—"}`
      );
    }
  }
  textLines.push("", "LISTES NOMINATIVES :", "");
  textLines.push(`Nouvelles inscriptions (${d.newCandidates.length}) :`);
  for (const c of d.newCandidates) {
    textLines.push(
      `  - ${c.name} | ${c.phone ?? "—"} | ${c.department ?? "—"} | ${c.profession ?? "—"}`
    );
  }
  if (d.newCandidates.length === 0) textLines.push("  (aucune)");
  textLines.push("");
  textLines.push(`Paiements encaissés (${d.paidPayments.length}) :`);
  for (const p of d.paidPayments) {
    textLines.push(
      `  - ${p.name} | ${formatAmount(p.amount, p.currency)} | ${providerLabel(p.provider)} | ${fmtDate(p.paidAt, true)}`
    );
  }
  if (d.paidPayments.length === 0) textLines.push("  (aucun)");
  textLines.push("");
  textLines.push(`Inscriptions non payées (${d.unpaidOldest.length}) — les plus anciennes d'abord :`);
  for (const c of d.unpaidOldest) {
    const st = c.paymentState === "pending"
      ? `demande en attente (${providerLabel(c.provider)})`
      : "aucun paiement demandé";
    textLines.push(
      `  - ${c.name} | ${c.phone ?? "—"} | ${c.department ?? "—"} | inscrit depuis ${c.daysWaiting} j | ${st}`
    );
  }
  if (d.unpaidOldest.length === 0) textLines.push("  (aucune — toutes les inscriptions sont réglées)");
  textLines.push("", "— COORIZON, briefing automatique", "Email réservé au SuperAdmin.");

  const text = textLines.join("\n");

  // ─── HTML ────────────────────────────────────────────────────────────────
  const aiBox = `
    <tr><td style="padding:4px 24px 0 24px;">
      <table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0;background:#f0fdf4;border:1px solid #bbf7d0;border-left:4px solid ${GREEN};border-radius:8px;">
        <tr><td style="padding:14px 16px;">
          <div style="font-size:10px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;color:${GREEN};margin-bottom:6px;">Analyse IA${ai.aiUsed ? "" : " (repli automatique — IA indisponible)"}</div>
          <p style="margin:0 0 10px 0;font-size:13px;line-height:1.6;color:#1e293b;">${esc(ai.summary)}</p>
          <div style="font-size:12px;line-height:1.6;color:#1e293b;">
            <div style="font-weight:700;margin-bottom:3px;">Constats</div>
            ${ai.constats.map((c) => `<div style="margin:0 0 4px 0;">• ${esc(c)}</div>`).join("")}
            <div style="font-weight:700;margin:10px 0 3px 0;">Recommandations</div>
            ${ai.recommandations.map((c) => `<div style="margin:0 0 4px 0;">→ ${esc(c)}</div>`).join("")}
          </div>
        </td></tr>
      </table>
    </td></tr>`;

  const paidSection = `
    ${sectionTitle("Paiements encaissés", GREEN)}
    <tr><td style="padding:0 24px 6px 24px;">
      ${
        d.paidPayments.length === 0
          ? emptyBox("Aucun paiement encaissé sur la période.", GREEN)
          : rowTable(
              [
                { header: "Candidat", width: "26%" },
                { header: "Montant", width: "22%" },
                { header: "Moyen", width: "18%" },
                { header: "Le", width: "16%" },
                { header: "Téléphone", width: "18%" },
              ],
              d.paidPayments.slice(0, 20).map((p) => [
                { text: esc(p.name), bold: true },
                { text: esc(formatAmount(p.amount, p.currency)), color: GREEN, bold: true },
                { text: esc(providerLabel(p.provider)) },
                { text: esc(fmtDate(p.paidAt, true)) },
                { text: esc(p.phone ?? "—") },
              ])
            )
      }
    </td></tr>`;

  const unpaidSection = `
    ${sectionTitle("Inscriptions non payées", RED)}
    <tr><td style="padding:0 24px 6px 24px;">
      <table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0;background:#fef2f2;border:1px solid #fecaca;border-left:4px solid ${RED};border-radius:8px;">
        <tr><td style="padding:12px 16px;font-size:13px;color:#7f1d1d;">
          <strong>${d.unpaidCount}</strong> inscription(s) non réglée(s) — <strong>${esc(
            formatAmount(d.unpaidTotalDue, d.unpaidCurrency)
          )}</strong> de recettes en attente&nbsp;:
          ${d.unpaidNoPaymentCount} sans demande de paiement · ${d.unpaidPendingCount} avec demande en attente (Wave / RDV espèces).
        </td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:10px 24px 0 24px;">
      ${
        d.unpaidOldest.length === 0
          ? emptyBox("Toutes les inscriptions sont réglées — rien à relancer.", GREEN)
          : candidatesTable(d.unpaidOldest, 20)
      }
    </td></tr>`;

  const newSection = `
    ${sectionTitle(`Nouvelles inscriptions (${d.newCandidatesCount})`)}
    <tr><td style="padding:0 24px 6px 24px;">
      ${
        d.newCandidates.length === 0
          ? emptyBox("Aucune nouvelle inscription sur la période.")
          : candidatesTable(d.newCandidates, 15)
      }
    </td></tr>`;

  const agendaRows = d.cashAppointments.map((a) => [
    { text: esc(a.name), bold: true },
    { text: esc(fmtDate(a.scheduledAt, true)) },
    { text: esc(a.phone ?? "—") },
    { text: esc(formatAmount(a.amount, a.currency)) },
  ]);
  const agendaSection =
    d.cashAppointments.length > 0
      ? `
    ${sectionTitle(d.cashAppointmentsLabel, AMBER)}
    <tr><td style="padding:0 24px 6px 24px;">
      ${rowTable(
        [
          { header: "Candidat", width: "34%" },
          { header: "Rendez-vous", width: "24%" },
          { header: "Téléphone", width: "20%" },
          { header: "Montant", width: "22%" },
        ],
        agendaRows
      )}
    </td></tr>`
      : "";

  const comparison =
    d.previousPeriod !== undefined
      ? `
    ${sectionTitle("Comparaison avec la période précédente")}
    <tr><td style="padding:0 24px 6px 24px;">
      ${rowTable(
        [
          { header: "Indicateur" },
          { header: "Période précédente", width: "24%" },
          { header: "Période actuelle", width: "24%" },
          { header: "Évolution", width: "18%" },
        ],
        [
          (() => {
            const prev = d.previousPeriod!.newCandidates;
            const cur = d.newCandidatesCount;
            const diff = cur - prev;
            return [
              { text: "Nouvelles inscriptions" },
              { text: String(prev) },
              { text: String(cur) },
              { text: `${diff > 0 ? "+" : ""}${diff}`, color: diff >= 0 ? GREEN : RED, bold: true },
            ];
          })(),
          (() => {
            const prev = d.previousPeriod!.paidTotal;
            const cur = d.paidTotal;
            const diff = cur - prev;
            return [
              { text: "Recettes encaissées" },
              { text: esc(formatAmount(prev, d.previousPeriod!.paidCurrency)) },
              { text: esc(formatAmount(cur, d.paidCurrency)) },
              { text: `${diff > 0 ? "+" : ""}${esc(formatAmount(diff, d.paidCurrency))}`, color: diff >= 0 ? GREEN : RED, bold: true },
            ];
          })(),
        ]
      )}
    </td></tr>`
      : "";

  const extraLists: string[] = [];
  if (d.topDepartments && d.topDepartments.length > 0) {
    extraLists.push(
      `<tr><td style="padding:0 24px 6px 24px;font-size:12px;color:#1e293b;"><strong>Top centres de formation (nouvelles inscriptions)&nbsp;:</strong> ${d.topDepartments
        .map((t) => `${esc(t.label)} (${t.count})`)
        .join(", ")}</td></tr>`
    );
  }
  if (d.topProfessions && d.topProfessions.length > 0) {
    extraLists.push(
      `<tr><td style="padding:0 24px 6px 24px;font-size:12px;color:#1e293b;"><strong>Top métiers demandés&nbsp;:</strong> ${d.topProfessions
        .map((t) => `${esc(t.label)} (${t.count})`)
        .join(", ")}</td></tr>`
    );
  }
  if (d.byItalianLevel && d.byItalianLevel.length > 0) {
    extraLists.push(
      `<tr><td style="padding:0 24px 6px 24px;font-size:12px;color:#1e293b;"><strong>Niveaux italien (candidats actifs)&nbsp;:</strong> ${d.byItalianLevel
        .map((t) => `${esc(t.label)} (${t.count})`)
        .join(", ")}</td></tr>`
    );
  }
  if (d.applicationsByStatus && d.applicationsByStatus.length > 0) {
    extraLists.push(
      `<tr><td style="padding:0 24px 6px 24px;font-size:12px;color:#1e293b;"><strong>Pipeline candidatures&nbsp;:</strong> ${d.applicationsByStatus
        .map((t) => `${esc(t.label)} (${t.count})`)
        .join(", ")}</td></tr>`
    );
  }
  if (typeof d.totalCandidates === "number") {
    extraLists.push(
      `<tr><td style="padding:0 24px 6px 24px;font-size:12px;color:#1e293b;"><strong>Base candidats&nbsp;:</strong> ${d.totalCandidates} actif(s), dont ${d.candidatesWithAccess ?? 0} avec forfait validé.</td></tr>`
    );
  }
  const extrasSection =
    extraLists.length > 0
      ? `${sectionTitle("Détails & tendances")}<tr><td style="padding:0 24px 6px 24px;"><table role="presentation" width="100%" style="border-collapse:collapse;">${extraLists.join("")}</table></td></tr>`
      : "";

  const html = `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#eef2f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <table role="presentation" width="100%" style="border-collapse:collapse;background:#eef2f7;padding:24px 0;">
    <tr><td align="center">
      <table role="presentation" width="640" style="max-width:640px;width:100%;border-collapse:separate;border-spacing:0;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(15,42,67,0.12);">
        <tr><td style="background:${NAVY};padding:20px 24px;">
          <table role="presentation" width="100%"><tr>
            <td>
              <div style="font-size:18px;font-weight:800;color:#ffffff;letter-spacing:1px;">COORIZON</div>
              <div style="font-size:12px;color:#9fb3c8;margin-top:2px;">${esc(d.typeLabel)} — briefing automatique SuperAdmin</div>
            </td>
            <td align="right" style="vertical-align:middle;">
              <div style="display:inline-block;background:${d.unpaidCount > 0 ? RED : GREEN};color:#ffffff;font-size:12px;font-weight:700;padding:6px 12px;border-radius:999px;">${d.unpaidCount} non payée(s)</div>
            </td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:16px 24px 0 24px;font-size:12px;color:${MUTED};">${esc(d.periodLabel)} — généré le ${esc(fmtDate(d.generatedAt, true))} (heure de Dakar).</td></tr>
        ${aiBox}
        ${sectionTitle("Chiffres clés")}
        ${kpiGrid([
          { value: String(d.newCandidatesCount), label: "Nouvelles inscriptions" },
          { value: String(d.paidCount), label: "Paiements encaissés", color: GREEN },
          { value: esc(formatAmount(d.paidTotal, d.paidCurrency).replace(/\s/g, " ")), label: "Recettes encaissées", color: GREEN },
          { value: String(d.unpaidCount), label: "Inscriptions non payées", color: d.unpaidCount > 0 ? RED : GREEN },
        ])}
        ${newSection}
        ${paidSection}
        ${unpaidSection}
        ${agendaSection}
        ${comparison}
        ${extrasSection}
        <tr><td style="padding:22px 24px 6px 24px;border-top:1px solid #e2e8f0;">
          <p style="margin:0;font-size:10px;line-height:1.5;color:${MUTED};">
            Briefing automatique COORIZON — réservé au SuperAdmin. Données calculées à l'heure de Dakar (GMT+0).
            Analyse IA générée automatiquement&nbsp;: vérifiez les chiffres dans le back-office avant toute décision.
          </p>
        </td></tr>
        <tr><td style="padding:0 24px 20px 24px;">
          <p style="margin:0;font-size:10px;color:#94a3b8;">— L'équipe COORIZON · Formation en italien &amp; accompagnement à l'immigration professionnelle vers l'Italie.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}
