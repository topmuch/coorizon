// COORIZON — Parsing des fichiers d'import d'élèves dans une classe.
//
// Formats supportés :
//  - CSV  (.csv / .txt) : séparateurs , ; ou tabulation, guillemets gérés.
//    Colonnes attendues : Prénom ; Nom ; Téléphone ; (Référence optionnelle).
//  - Word (.docx)       : tableaux du document. Chaque ligne est interprétée
//    avec des heuristiques robustes (le fichier type contient les colonnes
//    « N. Prénom | — | Nom | Référence FS-2026-… | Téléphone »).
//
// Les anciens .doc (binaire Word 97) ne sont pas supportés : demander une
// conversion en .docx.

import AdmZip from "adm-zip";

// ─── Types ──────────────────────────────────────────────────────────────────

export interface ParsedStudent {
  firstName: string;
  lastName: string;
  phone: string | null;
  reference: string | null;
}

export interface InvalidRow {
  line: number; // numéro de ligne (1-based, lignes de données)
  preview: string;
  reason: string;
}

export interface ParseResult {
  students: ParsedStudent[];
  invalid: InvalidRow[];
  totalRows: number; // lignes de données trouvées (hors lignes vides)
}

// ─── Normalisation ──────────────────────────────────────────────────────────

/** Collapse les espaces, supprime les espaces extrêmes. */
function cleanText(value: string): string {
  return value.replace(/[\u00A0\u202F]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Normalise un numéro de téléphone sénégalais :
 *  - supprime espaces, points, tirets, parenthèses ;
 *  - retire l'indicatif +221 / 221 ;
 *  - valable si 9 chiffres commençant par 7 ou 3 (mobiles/fixes SN).
 * Renvoie le numéro normalisé ("788732353") ou null si non reconnaissable.
 */
export function normalizeSenegalPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  let n = digits.replace(/^\+/, "");
  if (n.startsWith("00221")) n = n.slice(5);
  else if (n.startsWith("221") && n.length > 9) n = n.slice(3);
  if (/^[73]\d{8}$/.test(n)) return n;
  return null;
}

/** Normalise une référence de type « FS -2026-000849 » → « FS-2026-000849 ». */
function normalizeReference(raw: string): string | null {
  const cleaned = cleanText(raw).toUpperCase().replace(/\s*[-–—]\s*/g, "-");
  // Lettre(s) + année à 4 chiffres + numéro — ex. FS-2026-000849, FAC-2026-123
  if (/^[A-Z]{1,5}-\d{2,4}-\d{2,8}$/.test(cleaned)) return cleaned;
  return null;
}

/** Supprime la numérotation inline « 1. », « 12) », « 5 - » d'un prénom. */
function stripLeadingIndex(value: string): string {
  return value.replace(/^\s*\d{1,3}\s*[.):\-–]\s+/, "");
}

/** Décode les entités XML basiques. */
function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)))
    .replace(/&amp;/g, "&");
}

// ─── Extraction d'une ligne (liste de cellules) ─────────────────────────────

const HEADER_KEYWORDS =
  /(prenom|prénom|nom|lastname|firstname|telephone|téléphone|tel|phone|contact|reference|référence|numero|numéro)/i;

function isHeaderRow(cells: string[]): boolean {
  const filled = cells.filter((c) => c.length > 0);
  if (filled.length < 2) return false;
  const matches = filled.filter((c) => HEADER_KEYWORDS.test(c)).length;
  return matches >= 2 && filled.every((c) => normalizeSenegalPhone(c) === null);
}

/**
 * Extrait un élève depuis une liste de cellules (ligne de tableau Word ou
 * ligne CSV). Heuristiques :
 *  1. le téléphone = première cellule ressemblant à un numéro sénégalais ;
 *  2. la référence = cellule de type « FS-2026-XXXXXX » (hors téléphone) ;
 *  3. les cellules restantes non vides : 1re = prénom, 2e = nom ; si une
 *     seule cellule multi-mots, le dernier mot devient le nom.
 */
export function extractStudentFromCells(cells: string[]): {
  student: ParsedStudent | null;
  reason?: string;
} {
  const cleaned = cells.map((c) => cleanText(c));
  const used = new Set<number>();

  // 1. Téléphone
  let phone: string | null = null;
  for (let i = 0; i < cleaned.length; i++) {
    const p = normalizeSenegalPhone(cleaned[i]);
    if (p) {
      phone = p;
      used.add(i);
      break;
    }
  }

  // 2. Référence
  let reference: string | null = null;
  for (let i = 0; i < cleaned.length; i++) {
    if (used.has(i) || !cleaned[i]) continue;
    const ref = normalizeReference(cleaned[i]);
    if (ref) {
      reference = ref;
      used.add(i);
      break;
    }
  }

  // 3. Noms
  const nameCells = cleaned
    .map((c, i) => ({ value: c, index: i }))
    .filter((c) => c.value && !used.has(c.index));

  let firstName = "";
  let lastName = "";
  if (nameCells.length === 0) {
    if (!phone && !reference) return { student: null };
    return { student: null, reason: "Nom du candidat manquant." };
  }
  if (nameCells.length === 1) {
    const tokens = stripLeadingIndex(nameCells[0].value).split(" ").filter(Boolean);
    if (tokens.length === 1) {
      firstName = tokens[0];
    } else if (tokens.length >= 2) {
      lastName = tokens[tokens.length - 1];
      firstName = tokens.slice(0, -1).join(" ");
    }
  } else {
    firstName = stripLeadingIndex(nameCells[0].value);
    // Les cellules suivantes éventuelles sont concaténées au nom.
    lastName = nameCells
      .slice(1)
      .map((c) => stripLeadingIndex(c.value))
      .join(" ")
      .trim();
  }

  firstName = firstName.trim();
  lastName = lastName.trim();

  if (!firstName) {
    return { student: null, reason: "Prénom manquant ou illisible." };
  }
  if (firstName.length < 2 || /^[0-9]+$/.test(firstName)) {
    return { student: null, reason: `Prénom invalide (« ${firstName} »).` };
  }

  return { student: { firstName, lastName, phone, reference } };
}

// ─── CSV ────────────────────────────────────────────────────────────────────

function detectDelimiter(line: string): string {
  const candidates = [";", ",", "\t"];
  let best = ";";
  let bestCount = -1;
  for (const d of candidates) {
    const count = line.split(d).length - 1;
    if (count > bestCount) {
      bestCount = count;
      best = d;
    }
  }
  return best;
}

/** Parseur CSV minimal : gère guillemets, échappement "" et retours ligne. */
function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else if (ch === "\r") {
      // ignoré (géré par \n)
    } else {
      field += ch;
    }
  }
  // Dernière ligne (si non vide)
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export function parseCsvStudents(text: string): ParseResult {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim() !== "") ?? "";
  const delimiter = detectDelimiter(firstLine);
  const rows = parseCsvRows(text, delimiter);

  const students: ParsedStudent[] = [];
  const invalid: InvalidRow[] = [];
  let totalRows = 0;

  rows.forEach((cells, idx) => {
    const cleaned = cells.map((c) => cleanText(c));
    if (cleaned.every((c) => c === "")) return;
    if (idx === 0 && isHeaderRow(cleaned)) return; // ligne d'en-tête
    totalRows++;
    const { student, reason } = extractStudentFromCells(cleaned);
    if (student) students.push(student);
    else
      invalid.push({
        line: totalRows,
        preview: cleaned.filter(Boolean).join(" · ").slice(0, 80) || "(ligne vide)",
        reason: reason ?? "Ligne illisible.",
      });
  });

  return { students, invalid, totalRows };
}

// ─── Word (.docx) ───────────────────────────────────────────────────────────

function extractTextFromCell(cellXml: string): string {
  // <w:tab/> et <w:br/> valent espace, puis on concatène les <w:t>.
  const prepared = cellXml
    .replace(/<w:tab\s*\/>/g, " ")
    .replace(/<w:br\s*\/>/g, " ");
  const parts: string[] = [];
  const re = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(prepared)) !== null) {
    parts.push(m[1]);
  }
  return decodeXmlEntities(parts.join(" "));
}

/**
 * Parse un fichier .docx : parcourt TOUS les tableaux du document et
 * extrait un élève par ligne de tableau.
 */
export function parseDocxStudents(buffer: Buffer): ParseResult {
  let zip: AdmZip;
  try {
    zip = new AdmZip(buffer);
  } catch {
    throw new Error("Fichier Word illisible — le fichier est peut-être corrompu.");
  }
  const entry = zip.getEntry("word/document.xml");
  if (!entry) {
    throw new Error(
      "Document Word invalide (word/document.xml introuvable). Enregistrez le fichier au format .docx."
    );
  }
  const xml = zip.readAsText(entry);

  // Tableaux → lignes → cellules (les tableaux imbriqués sont ignorés)
  const tableBlocks = xml.match(/<w:tbl(?:\s[^>]*)?>[\s\S]*?<\/w:tbl>/g) ?? [];
  const students: ParsedStudent[] = [];
  const invalid: InvalidRow[] = [];
  let totalRows = 0;
  let headerSeen = false;

  for (const table of tableBlocks) {
    // Retirer d'abord les balises englobantes, PUIS les tableaux imbriqués
    // (sinon le motif de strip imbriqué matcherait le tableau entier).
    let innerTable = table
      .replace(/^<w:tbl(?:\s[^>]*)?>/, "")
      .replace(/<\/w:tbl>$/, "");
    innerTable = innerTable.replace(/<w:tbl(?:\s[^>]*)?>[\s\S]*?<\/w:tbl>/g, "");
    const rowBlocks = innerTable.match(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g) ?? [];

    for (const rowXml of rowBlocks) {
      const cellBlocks = rowXml.match(/<w:tc(?:\s[^>]*)?>[\s\S]*?<\/w:tc>/g) ?? [];
      if (cellBlocks.length === 0) continue;
      const cells = cellBlocks.map((c) => cleanText(extractTextFromCell(c)));
      if (cells.every((c) => c === "")) continue;

      // En-tête éventuel du tableau (une seule fois)
      if (!headerSeen && isHeaderRow(cells)) {
        headerSeen = true;
        continue;
      }

      totalRows++;
      const { student, reason } = extractStudentFromCells(cells);
      if (student) {
        students.push(student);
      } else {
        invalid.push({
          line: totalRows,
          preview: cells.filter(Boolean).join(" · ").slice(0, 80) || "(ligne vide)",
          reason: reason ?? "Ligne illisible.",
        });
      }
    }
  }

  if (tableBlocks.length === 0) {
    throw new Error(
      "Aucun tableau détecté dans le document Word. Le fichier doit contenir un tableau avec prénom, nom et téléphone."
    );
  }

  return { students, invalid, totalRows };
}

// ─── Déduplication ──────────────────────────────────────────────────────────

function studentKey(student: ParsedStudent): string {
  if (student.phone) return `tel:${student.phone}`;
  return `nom:${student.firstName.toLowerCase()} ${student.lastName.toLowerCase()}`;
}

export interface DedupeOutcome {
  unique: ParsedStudent[];
  duplicates: { student: ParsedStudent; reason: string }[];
}

/**
 * Déduplique une liste d'élèves :
 *  - doublons internes au fichier (même téléphone, ou même nom sans téléphone) ;
 *  - doublons avec les téléphones déjà présents dans la classe
 *    (`existingPhones`) ou les noms déjà enregistrés (`existingNames`).
 */
export function dedupeStudents(
  students: ParsedStudent[],
  existingPhones: Set<string>,
  existingNames: Set<string>
): DedupeOutcome {
  const unique: ParsedStudent[] = [];
  const duplicates: { student: ParsedStudent; reason: string }[] = [];
  const seenInFile = new Set<string>();

  for (const s of students) {
    const key = studentKey(s);
    if (seenInFile.has(key)) {
      duplicates.push({
        student: s,
        reason: s.phone
          ? `Téléphone ${s.phone} déjà présent dans le fichier.`
          : `${s.firstName} ${s.lastName} déjà présent dans le fichier.`,
      });
      continue;
    }
    if (s.phone && existingPhones.has(s.phone)) {
      duplicates.push({ student: s, reason: `Téléphone ${s.phone} déjà présent dans la classe.` });
      continue;
    }
    const nameKey = `nom:${s.firstName.toLowerCase()} ${s.lastName.toLowerCase()}`;
    if (existingNames.has(nameKey)) {
      duplicates.push({
        student: s,
        reason: `${s.firstName} ${s.lastName} figure déjà dans la classe.`,
      });
      continue;
    }
    seenInFile.add(key);
    if (s.phone) existingPhones.add(s.phone);
    existingNames.add(nameKey);
    unique.push(s);
  }

  return { unique, duplicates };
}

/** Type de fichier d'import à partir du nom. */
export function detectImportKind(
  fileName: string
): "csv" | "docx" | "unsupported" {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) return "csv";
  if (lower.endsWith(".docx")) return "docx";
  return "unsupported";
}
