import ZAI from "z-ai-web-dev-sdk";
import { formatAmount } from "@/lib/format-currency";
import { providerLabel, type BriefingData, type PersonRow } from "@/lib/briefing-data";

/**
 * AI layer of the scheduled briefings.
 *
 * The LLM receives ONLY aggregated numbers + names/phones of the action
 * lists and produces: a short narrative summary, 2-3 key observations and
 * 2-3 actionable recommendations (all in French).
 *
 * Guaranteed fallback: if the AI is unavailable / returns garbage, a
 * deterministic narrative is built from the data so the briefing email is
 * ALWAYS sent.
 */

export interface BriefingNarrative {
  /** 2-4 phrases de synthèse narrative. */
  summary: string;
  /** 2-3 constats clés (chiffres à l'appui). */
  constats: string[];
  /** 2-3 recommandations d'actions concrètes. */
  recommandations: string[];
  aiUsed: boolean;
}

function personLine(p: PersonRow): string {
  const pay =
    p.paymentState === "pending"
      ? `demande en attente (${providerLabel(p.provider)})`
      : "aucun paiement demandé";
  return `- ${p.name} | tel: ${p.phone ?? "—"} | ${p.department ?? "—"} | ${p.profession ?? "—"} | inscrit depuis ${p.daysWaiting} j | ${pay}`;
}

/** Compact French digest of the collected data (the LLM's only input). */
function buildDigest(d: BriefingData): string {
  const lines: string[] = [];
  lines.push(`TYPE: ${d.typeLabel}`);
  lines.push(`PÉRIODE: ${d.periodLabel}`);
  lines.push("");
  lines.push(
    `NOUVELLES INSCRIPTIONS (${d.periodLabel}): ${d.newCandidatesCount}`
  );
  for (const c of d.newCandidates.slice(0, 15)) lines.push(personLine(c));
  lines.push("");
  lines.push(
    `PAIEMENTS ENCAISSÉS SUR LA PÉRIODE: ${d.paidCount} pour ${formatAmount(d.paidTotal, d.paidCurrency)}`
  );
  if (d.paidByProvider.length > 0) {
    lines.push(
      `  répartition: ${d.paidByProvider.map((p) => `${p.label}: ${p.count}`).join(", ")}`
    );
  }
  for (const p of d.paidPayments.slice(0, 15)) {
    lines.push(
      `- ${p.name} | ${formatAmount(p.amount, p.currency)} | ${providerLabel(p.provider)} | ${p.paidAt}`
    );
  }
  lines.push("");
  lines.push(
    `INSCRIPTIONS NON PAYÉES (TOTAL CUMULÉ): ${d.unpaidCount} pour ${formatAmount(d.unpaidTotalDue, d.unpaidCurrency)} en attente`
  );
  lines.push(`  dont sans aucune demande de paiement: ${d.unpaidNoPaymentCount}`);
  lines.push(`  dont demande en attente (Wave / RDV espèces): ${d.unpaidPendingCount}`);
  for (const c of d.unpaidOldest.slice(0, 25)) lines.push(personLine(c));
  lines.push("");
  if (d.cashAppointments.length > 0) {
    lines.push(`${d.cashAppointmentsLabel.toUpperCase()}: ${d.cashAppointments.length}`);
    for (const a of d.cashAppointments.slice(0, 15)) {
      lines.push(
        `- ${a.name} | tel: ${a.phone ?? "—"} | ${a.scheduledAt} | ${formatAmount(a.amount, a.currency)}`
      );
    }
    lines.push("");
  }
  if (d.previousPeriod) {
    lines.push(
      `PÉRIODE PRÉCÉDENTE COMPARABLE: ${d.previousPeriod.newCandidates} inscriptions, ${d.previousPeriod.paidCount} paiements, ${formatAmount(d.previousPeriod.paidTotal, d.previousPeriod.paidCurrency)}`
    );
    lines.push("");
  }
  if (d.topDepartments && d.topDepartments.length > 0) {
    lines.push(
      `TOP CENTRES DE FORMATION (nouvelles inscriptions): ${d.topDepartments.map((t) => `${t.label} (${t.count})`).join(", ")}`
    );
  }
  if (d.topProfessions && d.topProfessions.length > 0) {
    lines.push(
      `TOP MÉTIERS DEMANDÉS (nouvelles inscriptions): ${d.topProfessions.map((t) => `${t.label} (${t.count})`).join(", ")}`
    );
  }
  if (d.byItalianLevel && d.byItalianLevel.length > 0) {
    lines.push(
      `NIVEAUX ITALIEN (tous candidats actifs): ${d.byItalianLevel.map((t) => `${t.label} (${t.count})`).join(", ")}`
    );
  }
  if (d.applicationsByStatus && d.applicationsByStatus.length > 0) {
    lines.push(
      `PIPELINE CANDIDATURES: ${d.applicationsByStatus.map((t) => `${t.label}: ${t.count}`).join(", ")}`
    );
  }
  if (typeof d.totalCandidates === "number") {
    lines.push(
      `BASE CANDIDATS: ${d.totalCandidates} actifs, dont ${d.candidatesWithAccess ?? 0} avec forfait validé (accès formation)`
    );
  }
  return lines.join("\n");
}

const SYSTEM_PROMPT = `Tu es l'analyste IA de COORIZON, plateforme de formation en langue italienne et d'accompagnement à l'immigration professionnelle vers l'Italie, dédiée aux candidats sénégalais.
Tu rédiges des briefings internes pour le SuperAdmin (dirigeant), en français, ton professionnel, direct et actionnable.
Le forfait d'inscription est de 380 000 FCFA ; un candidat non payé est du chiffre d'affaires "dormant" à relancer.
Tu reçois les chiffres de la plateforme sur une période donnée.

Réponds UNIQUEMENT avec un JSON valide (aucun texte autour, pas de bloc markdown) au format exact :
{"summary": "2 à 4 phrases de synthèse narrative de la période", "constats": ["constat 1 chiffré", "constat 2", "constat 3"], "recommandations": ["action 1", "action 2", "action 3"]}

Règles :
- "summary" : ton narratif, cite les chiffres essentiels (inscriptions, paiements, encaissé, non payés), maximum 4 phrases.
- "constats" : 2 à 3 points chiffrés marquants (tendances, montants dormants, rendez-vous à venir, comparaison avec la période précédente si présente).
- "recommandations" : 2 à 3 actions concrètes pour les prochaines heures/jours (qui relancer en priorité — cite des noms si pertinent —, quoi préparer, quoi vérifier).
- Si tout est à zéro, dis-le simplement et encourage l'équipe (pas de dramatisation).
- N'invente AUCUN chiffre qui n'est pas dans les données.`;

/** Deterministic narrative used when the AI is unavailable. */
function fallbackNarrative(d: BriefingData): BriefingNarrative {
  const parts: string[] = [];
  parts.push(
    `${d.newCandidatesCount} nouvelle(s) inscription(s) et ${d.paidCount} paiement(s) encaissé(s) (${formatAmount(
      d.paidTotal,
      d.paidCurrency
    )}) sur la période.`
  );
  parts.push(
    `${d.unpaidCount} inscription(s) restent non payée(s), soit ${formatAmount(
      d.unpaidTotalDue,
      d.unpaidCurrency
    )} en attente de règlement.`
  );
  if (d.cashAppointments.length > 0) {
    parts.push(
      `${d.cashAppointmentsLabel} : ${d.cashAppointments.length}.`
    );
  }
  const constats: string[] = [];
  constats.push(
    `Inscriptions non payées : ${d.unpaidNoPaymentCount} sans demande de paiement, ${d.unpaidPendingCount} avec demande en attente (Wave / RDV espèces).`
  );
  if (d.previousPeriod) {
    const diff = d.newCandidatesCount - d.previousPeriod.newCandidates;
    const sign = diff > 0 ? "+" : "";
    constats.push(
      `Comparaison période précédente : ${d.previousPeriod.newCandidates} inscription(s) et ${formatAmount(
        d.previousPeriod.paidTotal,
        d.previousPeriod.paidCurrency
      )} encaissé(s) — évolutions : ${sign}${diff} inscription(s).`
    );
  }
  if (d.paidByProvider.length > 0) {
    constats.push(
      `Encaissements par moyen : ${d.paidByProvider.map((p) => `${p.label} (${p.count})`).join(", ")}.`
    );
  }
  const recommandations: string[] = [];
  if (d.unpaidOldest.length > 0) {
    const oldest = d.unpaidOldest[0];
    recommandations.push(
      `Relancer en priorité les inscriptions les plus anciennes non réglées (à partir de ${oldest.name}, inscrit depuis ${oldest.daysWaiting} jour(s)${oldest.phone ? `, tél. ${oldest.phone}` : ""}).`
    );
  }
  if (d.cashAppointments.length > 0) {
    recommandations.push(
      `Préparer les rendez-vous espèces à venir (${d.cashAppointments.length}) et confirmer les créneaux par WhatsApp.`
    );
  }
  if (d.newCandidatesCount > 0) {
    recommandations.push(
      `Contacter les ${d.newCandidatesCount} nouveau(x) candidat(s) pour lancer la formation et sécuriser le paiement du forfait.`
    );
  }
  if (recommandations.length === 0) {
    recommandations.push(
      "Aucune action critique détectée : continuer la promotion de la plateforme et le suivi des candidats actifs."
    );
  }
  return {
    summary: parts.join(" "),
    constats,
    recommandations,
    aiUsed: false,
  };
}

function coerceNarrative(raw: string): BriefingNarrative | null {
  try {
    // Strip potential markdown fences around the JSON.
    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) return null;
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as {
      summary?: unknown;
      constats?: unknown;
      recommandations?: unknown;
    };
    const summary = typeof parsed.summary === "string" ? parsed.summary.trim() : "";
    const constats = Array.isArray(parsed.constats)
      ? parsed.constats.filter((c): c is string => typeof c === "string" && c.trim().length > 0)
      : [];
    const recommandations = Array.isArray(parsed.recommandations)
      ? parsed.recommandations.filter(
          (c): c is string => typeof c === "string" && c.trim().length > 0
        )
      : [];
    if (!summary || constats.length === 0 || recommandations.length === 0) return null;
    return { summary, constats, recommandations, aiUsed: true };
  } catch {
    return null;
  }
}

/** Generate the narrative for a briefing (AI with guaranteed fallback). */
export async function generateNarrative(d: BriefingData): Promise<BriefingNarrative> {
  try {
    const zai = await ZAI.create();
    const completion = await zai.chat.completions.create({
      messages: [
        {
          role: "assistant",
          content: SYSTEM_PROMPT,
        },
        {
          role: "user",
          content: `Voici les données de la plateforme COORIZON pour ce briefing :\n\n${buildDigest(d)}\n\nRédige le JSON du briefing.`,
        },
      ],
      thinking: { type: "disabled" },
    });
    const raw = completion.choices[0]?.message?.content ?? "";
    const narrative = coerceNarrative(raw);
    if (narrative) return narrative;
    return fallbackNarrative(d);
  } catch (e) {
    console.error(
      "[briefing-ai] AI narrative failed, falling back to deterministic text:",
      e instanceof Error ? e.message : e
    );
    return fallbackNarrative(d);
  }
}
