"use client";

import * as React from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  Send,
  Search,
  Eye,
  Users,
  User,
  Globe,
  Building2,
  Calendar,
  Mail,
  Briefcase,
  MapPin,
  FileText,
  MessageSquare,
  XCircle,
  AlertCircle,
  Inbox,
  Plus,
  ArrowRight,
  Download,
  Home,
  Phone,
  GraduationCap,
  Plane,
  Loader2,
  Trash2,
  School,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  buildInvoicePdf,
  invoiceFilename,
  loadCoorizonLogoDataUrl,
} from "@/lib/invoice-pdf";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatAmount } from "@/lib/format-currency";
import { cn } from "@/lib/utils";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { AdminClassesView, ClassAssignDialog } from "./admin-classes";

// ─── Types ─────────────────────────────────────────────────────────────────

type ApplicationStatus =
  | "Submitted"
  | "Preselected"
  | "Interview"
  | "Offered"
  | "Accepted"
  | "Rejected"
  | "Withdrawn"
  | "FormationPaid"
  | "FormationPending";

type ItemKind = "offer" | "formation";

interface PaymentSummary {
  amount: number;
  currency: string;
  paidAt: string | null;
  invoiceNumber: string | null;
  provider: string | null;
}

interface CandidateProfileSummary {
  desiredJob: string | null;
  sector: string | null;
  city: string | null;
  profession: string | null;
  department: string | null;
  preferredItalianRegion: string | null;
  educationLevel: string | null;
  italianLevel: string | null;
  nationality?: string | null;
  dateOfBirth?: string | null;
  trainingClass?: { id: string; name: string; department: string } | null;
}

interface CandidateSummary {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  phone: string | null;
  candidateProfile: CandidateProfileSummary | null;
}

/** Document uploaded by a candidate (admin candidate-detail API). */
interface CandidateDocumentItem {
  id: string;
  type: string;
  fileName: string;
  mimeType: string | null;
  sizeBytes: number | null;
  status: string;
  createdAt: string;
}

/** Full candidate detail served by GET /api/admin/candidates/[id]. */
interface AdminCandidateDetail {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  phone: string | null;
  candidateProfile: {
    nationality: string | null;
    residenceCountry: string | null;
    city: string | null;
    dateOfBirth: string | null;
    desiredJob: string | null;
    sector: string | null;
    educationLevel: string | null;
    profession: string | null;
    diplomas: string | null;
    experiences: string | null;
    skills: string | null;
    languages: string | null;
    italianLevel: string | null;
    department: string | null;
    preferredItalianRegion: string | null;
    availability: string | null;
    geographicMobility: string | null;
    completionPct: number;
  } | null;
  documents: CandidateDocumentItem[];
}

interface CompanySummary {
  id: string;
  legalName: string;
}

interface JobOfferSummary {
  id: string;
  title: string;
  city: string | null;
  company: CompanySummary;
}

interface ApplicationListItem {
  id: string;
  candidateId: string;
  jobOfferId: string;
  /** "offer" = candidature d'offre d'emploi · "formation" = inscription + paiement du forfait formation. */
  kind?: ItemKind;
  status: ApplicationStatus;
  coverLetter: string | null;
  recruiterNote: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
  candidate: CandidateSummary;
  jobOffer: JobOfferSummary;
  /** Renseigné uniquement pour kind = "formation". */
  payment?: PaymentSummary | null;
}

interface ApplicationsListResponse {
  applications: ApplicationListItem[];
  total: number;
  page: number;
  pageSize: number;
}

// ─── Status metadata ───────────────────────────────────────────────────────

interface StatusMeta {
  label: string;
  className: string;
  dotClassName: string;
}

function getStatusMeta(status: ApplicationStatus): StatusMeta {
  switch (status) {
    case "Submitted":
      return {
        label: "Candidature envoyée",
        className: "bg-blue-50 text-blue-700 border border-blue-200",
        dotClassName: "bg-blue-500",
      };
    case "Preselected":
      return {
        label: "Présélectionné",
        className: "bg-amber-50 text-amber-800 border border-amber-200",
        dotClassName: "bg-amber-500",
      };
    case "Interview":
      return {
        label: "Entretien",
        className: "bg-brand text-white border border-brand",
        dotClassName: "bg-white",
      };
    case "Offered":
      return {
        label: "Proposition",
        className: "bg-brand-green/15 text-brand-green border border-brand-green/30",
        dotClassName: "bg-brand-green",
      };
    case "Accepted":
      return {
        label: "Acceptée",
        className: "bg-brand-green text-white border border-brand-green",
        dotClassName: "bg-white",
      };
    case "Rejected":
      return {
        label: "Refusée",
        className: "bg-italian-red/10 text-italian-red border border-italian-red/30",
        dotClassName: "bg-italian-red",
      };
    case "Withdrawn":
      return {
        label: "Retirée",
        className: "bg-muted text-muted-foreground border border-border",
        dotClassName: "bg-muted-foreground",
      };
    case "FormationPaid":
      return {
        label: "Formation payée",
        className: "bg-brand-green text-white border border-brand-green",
        dotClassName: "bg-white",
      };
    case "FormationPending":
      return {
        label: "Paiement formation en attente",
        className: "bg-amber-50 text-amber-800 border border-amber-200",
        dotClassName: "bg-amber-500",
      };
    default:
      return {
        label: status,
        className: "bg-muted text-muted-foreground border border-border",
        dotClassName: "bg-muted-foreground",
      };
  }
}

// ─── Date helpers ──────────────────────────────────────────────────────────

function formatDateFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatDateTimeFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return (
    d.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }) +
    " à " +
    d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
  );
}

function fullNameOf(c: { firstName: string | null; lastName: string | null }): string {
  return `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim() || "Candidat";
}

/** jsPDF standard fonts use WinAnsi: replace unsupported glyphs (→, –, ’). */
function pdfSafe(value: string | null | undefined): string {
  if (value == null) return "";
  return value
    .replaceAll("\u2192", "->")
    .replaceAll("\u2013", "-")
    .replaceAll("\u2014", "-")
    .replaceAll("\u2019", "'")
    .replaceAll("\u00A0", " ");
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "candidat";
}

// ─── Constants ─────────────────────────────────────────────────────────────

import { SENEGAL_REGIONS } from "@/lib/senegal-data";

const PAGE_SIZE = 20;

const STATUS_OPTIONS: { value: ApplicationStatus; label: string }[] = [
  { value: "FormationPaid", label: "Formation payée" },
  { value: "FormationPending", label: "Paiement formation en attente" },
  { value: "Submitted", label: "Candidature envoyée" },
  { value: "Preselected", label: "Présélectionné" },
  { value: "Interview", label: "Entretien" },
  { value: "Offered", label: "Proposition" },
  { value: "Accepted", label: "Acceptée" },
  { value: "Rejected", label: "Refusée" },
  { value: "Withdrawn", label: "Retirée" },
];

function isFormation(item: ApplicationListItem): boolean {
  return item.kind === "formation";
}

// ─── Documents metadata (labels + status badges) ───────────────────────────

const DOC_TYPE_LABELS: Record<string, string> = {
  CV: "CV",
  Passport: "Passeport",
  IDCard: "Carte d'identité",
  Diploma: "Diplômes",
  WorkCertificate: "Attestation de travail",
  Certificate: "Certificats",
  CoverLetter: "Lettre de motivation",
  CompanyRegistration: "Registre de société",
  TaxId: "Identifiant fiscal",
  IDDocument: "Pièce d'identité",
  Other: "Autre document",
};

const DOC_STATUS_META: Record<string, { label: string; className: string }> = {
  Validated: {
    label: "Validé",
    className: "bg-brand-green/10 text-brand-green border border-brand-green/30",
  },
  Pending: {
    label: "En attente de validation",
    className: "bg-amber-50 text-amber-800 border border-amber-200",
  },
  Refused: {
    label: "Refusé",
    className: "bg-italian-red/10 text-italian-red border border-italian-red/30",
  },
  Expired: {
    label: "Expiré",
    className: "bg-muted text-muted-foreground border border-border",
  },
  NotProvided: {
    label: "Non fourni",
    className: "bg-muted text-muted-foreground border border-border",
  },
};

function docTypeLabel(type: string): string {
  return DOC_TYPE_LABELS[type] ?? type;
}

function docStatusMeta(status: string) {
  return DOC_STATUS_META[status] ?? DOC_STATUS_META.NotProvided;
}

function formatFileSize(bytes: number | null): string | null {
  if (bytes == null || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

// ─── Export / email defaults ────────────────────────────────────────────────

const DEFAULT_EXPORT_SUBJECT = "Liste des candidats — COORIZON";

const DEFAULT_EXPORT_BODY = `Monsieur,

Veuillez trouver ci-joint la liste des candidats sélectionnés (fichier PDF).

Restant à votre disposition pour toute information complémentaire, je vous prie d'agréer, Monsieur, l'expression de mes salutations distinguées.

— L'équipe COORIZON`; 

// ─── Component ─────────────────────────────────────────────────────────────

export function AdminApplications() {
  const [applications, setApplications] = React.useState<ApplicationListItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = React.useState<"all" | ApplicationStatus>("all");
  const [departmentFilter, setDepartmentFilter] = React.useState<string>("all");
  const [searchInput, setSearchInput] = React.useState("");
  const [appliedSearch, setAppliedSearch] = React.useState("");

  // Details dialog
  const [detailApp, setDetailApp] = React.useState<ApplicationListItem | null>(null);

  // Invoice email dialog (facture PDF du forfait validé — onglet candidature)
  const [invoiceEmailApp, setInvoiceEmailApp] = React.useState<ApplicationListItem | null>(null);
  const [invoiceMailTo, setInvoiceMailTo] = React.useState("");
  const [invoiceMailSubject, setInvoiceMailSubject] = React.useState("");
  const [invoiceMailBody, setInvoiceMailBody] = React.useState("");
  const [invoiceSending, setInvoiceSending] = React.useState(false);

  // Delete confirmation
  const [deleteApp, setDeleteApp] = React.useState<ApplicationListItem | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = React.useState<string | null>(null);

  // Export / email dialog state
  const [showExportDialog, setShowExportDialog] = React.useState(false);
  const [allApps, setAllApps] = React.useState<ApplicationListItem[]>([]);
  const [loadingAll, setLoadingAll] = React.useState(false);
  const [exportCentre, setExportCentre] = React.useState("all");
  const [exportDate, setExportDate] = React.useState("all");
  const [exportCandidate, setExportCandidate] = React.useState("all");
  const [exportMode, setExportMode] = React.useState<"pdf" | "email">("pdf");
  const [mailTo, setMailTo] = React.useState("");
  const [mailSubject, setMailSubject] = React.useState(DEFAULT_EXPORT_SUBJECT);
  const [mailBody, setMailBody] = React.useState(DEFAULT_EXPORT_BODY);
  const [savingPdf, setSavingPdf] = React.useState(false);
  const [sendingMail, setSendingMail] = React.useState(false);
  const { toast } = useToast();

  // Add application dialog
  const [showAddDialog, setShowAddDialog] = React.useState(false);

  // Sub-view: "list" = candidatures · "classes" = classes par département
  const [view, setView] = React.useState<"list" | "classes">("list");

  // Class assignment dialog (formation candidatures)
  const [assignApp, setAssignApp] = React.useState<ApplicationListItem | null>(null);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Fetch list
  const fetchApplications = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (departmentFilter !== "all") qs.set("department", departmentFilter);
      if (appliedSearch.trim()) qs.set("q", appliedSearch.trim());
      qs.set("page", String(page));
      qs.set("pageSize", String(PAGE_SIZE));

      const res = await fetch(`/api/admin/applications?${qs.toString()}`, {
        credentials: "include",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Échec du chargement des candidatures.");
      }
      const data = (await res.json()) as ApplicationsListResponse;
      setApplications(data.applications);
      setTotal(data.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, departmentFilter, appliedSearch, page]);

  React.useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  // Reset to page 1 whenever filters change.
  React.useEffect(() => {
    setPage(1);
  }, [statusFilter, departmentFilter, appliedSearch]);

  const applySearch = () => {
    setAppliedSearch(searchInput.trim());
  };

  // ─── Delete action ───────────────────────────────────────────────────────
  const handleDeleteApplication = async () => {
    if (!deleteApp) return;
    setPendingDeleteId(deleteApp.id);
    try {
      const kind = isFormation(deleteApp) ? "formation" : "offer";
      const res = await fetch(
        `/api/admin/applications/${deleteApp.id}?kind=${kind}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Échec de la suppression.");
      }
      toast({
        title: "Candidature supprimée",
        description: `La candidature de ${fullNameOf(deleteApp.candidate)} a été supprimée définitivement.`,
      });
      setDeleteApp(null);
      await fetchApplications();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setPendingDeleteId(null);
    }
  };

  const onSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applySearch();
    }
  };

  const resetFilters = () => {
    setStatusFilter("all");
    setDepartmentFilter("all");
    setSearchInput("");
    setAppliedSearch("");
    setPage(1);
  };

  const hasActiveFilters =
    statusFilter !== "all" || departmentFilter !== "all" || appliedSearch.trim().length > 0;

  // ─── PDF export: full dossier of one candidature ─────────────────────
  const exportDossierPdf = (app: ApplicationListItem) => {
    const c = app.candidate;
    const p = c.candidateProfile;
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(20, 90, 50);
    doc.text("COORIZON", 40, 54);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(90, 90, 90);
    doc.text("Dossier de candidature", 40, 70);
    doc.setDrawColor(20, 90, 50);
    doc.setLineWidth(1);
    doc.line(40, 80, pageWidth - 40, 80);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(30, 30, 30);
    doc.text(pdfSafe(`${fullNameOf(c)} - ${app.jobOffer.title}`), 40, 102);

    autoTable(doc, {
      startY: 118,
      styles: { font: "helvetica", fontSize: 9, cellPadding: 5 },
      headStyles: { fillColor: [20, 90, 50], textColor: 255 },
      head: [["Informations du candidat", ""]],
      body: [
        ["Nom complet", fullNameOf(c)],
        ["Email", c.email],
        ["Telephone", c.phone ?? "-"],
        ["Centre de formation", p?.department ? `Centre de ${p.department}` : "-"],
        ["Profession", p?.profession ?? "-"],
        ["Poste recherche", p?.desiredJob ?? "-"],
        ["Secteur", p?.sector ?? "-"],
        ["Ville", p?.city ?? "-"],
        ["Niveau d'etudes", pdfSafe(p?.educationLevel) ?? "-"],
        ["Niveau d'italien", p?.italianLevel ?? "-"],
        ["Region italienne souhaitee", p?.preferredItalianRegion ?? "-"],
      ],
      theme: "grid",
      columnStyles: { 0: { fontStyle: "bold", cellWidth: 180 } },
    });

    type WithLastAutoTable = { lastAutoTable?: { finalY: number } };
    let y = ((doc as unknown as WithLastAutoTable).lastAutoTable?.finalY ?? 300) + 28;

    autoTable(doc, {
      startY: y,
      styles: { font: "helvetica", fontSize: 9, cellPadding: 5 },
      headStyles: { fillColor: [40, 60, 90], textColor: 255 },
      head: [["Candidature", ""]],
      body: isFormation(app)
        ? [
            ["Type", "Inscription à la formation (forfait)"],
            [
              "Montant",
              app.payment ? pdfSafe(formatAmount(app.payment.amount, app.payment.currency)) : "-",
            ],
            ["Facture", pdfSafe(app.payment?.invoiceNumber) || "-"],
            ["Statut", pdfSafe(getStatusMeta(app.status).label)],
            ["Demande créée le", formatDateTimeFr(app.createdAt)],
            ["Derniere mise a jour", formatDateTimeFr(app.updatedAt)],
          ]
        : [
            ["Offre", pdfSafe(app.jobOffer.title)],
            ["Entreprise", pdfSafe(app.jobOffer.company.legalName)],
            ["Ville de l'offre", app.jobOffer.city ?? "-"],
            ["Statut", pdfSafe(getStatusMeta(app.status).label)],
            ["Envoyee le", formatDateTimeFr(app.createdAt)],
            ["Derniere mise a jour", formatDateTimeFr(app.updatedAt)],
          ],
      theme: "grid",
      columnStyles: { 0: { fontStyle: "bold", cellWidth: 180 } },
    });

    y = ((doc as unknown as WithLastAutoTable).lastAutoTable?.finalY ?? y) + 28;

    if (app.coverLetter) {
      autoTable(doc, {
        startY: y,
        styles: { font: "helvetica", fontSize: 9, cellPadding: 5 },
        headStyles: { fillColor: [120, 120, 120], textColor: 255 },
        head: [["Lettre de motivation"]],
        body: [[pdfSafe(app.coverLetter)]],
        theme: "grid",
      });
      y = ((doc as unknown as WithLastAutoTable).lastAutoTable?.finalY ?? y) + 20;
    }

    if (app.recruiterNote) {
      autoTable(doc, {
        startY: y,
        styles: { font: "helvetica", fontSize: 9, cellPadding: 5 },
        headStyles: { fillColor: [180, 140, 40], textColor: 255 },
        head: [["Note de l'entreprise"]],
        body: [[pdfSafe(app.recruiterNote)]],
        theme: "grid",
      });
    }

    doc.setFontSize(8);
    doc.setTextColor(130, 130, 130);
    doc.text(
      `Document genere automatiquement par COORIZON le ${formatDateTimeFr(new Date().toISOString())}`,
      40,
      doc.internal.pageSize.getHeight() - 30
    );

    doc.save(`dossier-candidature-${slugify(fullNameOf(c))}-${formatDateFr(app.createdAt).replaceAll("/", "-")}.pdf`);
  };

  // ─── Export list: choose candidates (centre / date / one candidate / all)
  //     then download a PDF or send it by email with the PDF attached ────────

  const openExportDialog = async () => {
    setShowExportDialog(true);
    setLoadingAll(true);
    try {
      const acc: ApplicationListItem[] = [];
      for (let p = 1; p <= 5; p++) {
        const res = await fetch(`/api/admin/applications?page=${p}&pageSize=100`, {
          credentials: "include",
        });
        if (!res.ok) throw new Error("Impossible de charger les candidatures.");
        const data = (await res.json()) as ApplicationsListResponse;
        acc.push(...data.applications);
        if (acc.length >= data.total) break;
      }
      setAllApps(acc);
      setExportCentre("all");
      setExportDate("all");
      setExportCandidate("all");
      setExportMode("pdf");
      setMailTo("");
      setMailSubject(DEFAULT_EXPORT_SUBJECT);
      setMailBody(DEFAULT_EXPORT_BODY);
    } catch (e) {
      setShowExportDialog(false);
      toast({
        title: "Erreur",
        description: e instanceof Error ? e.message : "Impossible de charger les candidatures.",
        variant: "destructive",
      });
    } finally {
      setLoadingAll(false);
    }
  };

  const exportCentres = React.useMemo(() => {
    const set = new Set<string>();
    for (const a of allApps) {
      const d = a.candidate.candidateProfile?.department;
      if (d) set.add(d);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allApps]);

  const exportDates = React.useMemo(() => {
    const set = new Set<string>();
    for (const a of allApps) set.add(a.createdAt.slice(0, 10));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allApps]);

  const exportCandidates = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const a of allApps) map.set(a.candidateId, fullNameOf(a.candidate));
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allApps]);

  const filteredExportApps = React.useMemo(() => {
    return allApps.filter((a) => {
      if (
        exportCentre !== "all" &&
        a.candidate.candidateProfile?.department !== exportCentre
      )
        return false;
      if (exportDate !== "all" && a.createdAt.slice(0, 10) !== exportDate) return false;
      if (exportCandidate !== "all" && a.candidateId !== exportCandidate) return false;
      return true;
    });
  }, [allApps, exportCentre, exportDate, exportCandidate]);

  const exportFilterLabel = (): string => {
    const parts: string[] = [];
    if (exportCentre !== "all") parts.push(`Centre : ${exportCentre}`);
    if (exportDate !== "all") parts.push(`Date d'inscription : ${formatDateFr(exportDate)}`);
    if (exportCandidate !== "all") {
      const c = exportCandidates.find((x) => x.id === exportCandidate);
      if (c) parts.push(`Candidat : ${c.name}`);
    }
    return parts.length > 0
      ? pdfSafe(parts.join(" · "))
      : "Tous les candidats";
  };

  /** Build the landscape PDF table of the given candidatures. */
  const buildListPdfDoc = (apps: ApplicationListItem[], filterLabel: string): jsPDF => {
    const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(20, 90, 50);
    doc.text("COORIZON", 40, 44);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(80, 80, 80);
    doc.text(pdfSafe(`Liste des candidatures - ${filterLabel} (${apps.length})`), 40, 60);

    autoTable(doc, {
      startY: 74,
      styles: { font: "helvetica", fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [20, 90, 50], textColor: 255 },
      head: [[
        "Candidat", "Email", "Telephone", "Centre", "Profession",
        "Niveau etudes", "Region Italie", "Offre", "Entreprise", "Statut", "Date",
      ]],
      body: apps.map((app) => {
        const p = app.candidate.candidateProfile;
        return [
          fullNameOf(app.candidate),
          app.candidate.email,
          app.candidate.phone ?? "-",
          p?.department ?? "-",
          pdfSafe(p?.profession) ?? "-",
          pdfSafe(p?.educationLevel) ?? "-",
          p?.preferredItalianRegion ?? "-",
          pdfSafe(app.jobOffer.title),
          pdfSafe(app.jobOffer.company.legalName),
          pdfSafe(getStatusMeta(app.status).label),
          formatDateFr(app.createdAt),
        ];
      }),
      theme: "grid",
    });

    doc.setFontSize(8);
    doc.setTextColor(130, 130, 130);
    doc.text(
      `Document genere automatiquement par COORIZON le ${formatDateTimeFr(new Date().toISOString())}`,
      40,
      doc.internal.pageSize.getHeight() - 24
    );
    return doc;
  };

  /** Convert the generated PDF into a base64 payload for the email attachment. */
  const docToBase64 = (doc: jsPDF): string => {
    const bytes = new Uint8Array(doc.output("arraybuffer"));
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  };

  // ─── Facture PDF du forfait validé (onglet candidature) ────────────────
  const buildApplicationInvoicePdf = async (
    app: ApplicationListItem
  ): Promise<jsPDF> => {
    const payment = app.payment;
    const candidate = app.candidate;
    const name =
      `${candidate.firstName ?? ""} ${candidate.lastName ?? ""}`.trim() ||
      candidate.email;
    const logo = await loadCoorizonLogoDataUrl();
    return buildInvoicePdf(
      {
        invoiceNumber: payment?.invoiceNumber ?? "—",
        paidAt: payment?.paidAt ?? null,
        createdAt: app.createdAt,
        candidateName: name,
        candidateFirstName: candidate.firstName,
        candidateLastName: candidate.lastName,
        candidateEmail: candidate.email,
        candidatePhone: candidate.phone,
        trainingCenter: candidate.candidateProfile?.department ?? null,
        description: app.jobOffer.title,
        amount: payment?.amount ?? 0,
        currency: payment?.currency ?? "FCFA",
        paymentMethod: payment?.provider ?? null,
      },
      logo
    );
  };

  const handleInvoicePdfDownload = async (app: ApplicationListItem) => {
    if (!app.payment?.invoiceNumber) {
      toast({
        title: "Facture indisponible",
        description: "Aucune facture n'est associée à ce paiement.",
        variant: "destructive",
      });
      return;
    }
    const doc = await buildApplicationInvoicePdf(app);
    doc.save(invoiceFilename(app.payment.invoiceNumber));
    toast({
      title: "Facture téléchargée",
      description: `Le PDF de la facture ${app.payment.invoiceNumber} a été généré.`,
    });
  };

  const openInvoiceEmail = (app: ApplicationListItem) => {
    if (!app.payment?.invoiceNumber) {
      toast({
        title: "Facture indisponible",
        description: "Aucune facture n'est associée à ce paiement.",
        variant: "destructive",
      });
      return;
    }
    const candidate = app.candidate;
    const name =
      `${candidate.firstName ?? ""} ${candidate.lastName ?? ""}`.trim() || "Candidat";
    setInvoiceEmailApp(app);
    setInvoiceMailTo(candidate.email);
    setInvoiceMailSubject(
      `Votre facture COORIZON — ${app.payment.invoiceNumber}`
    );
    setInvoiceMailBody(
      `Bonjour ${name},\n\n` +
        `Veuillez trouver ci-joint votre facture ${app.payment.invoiceNumber} ` +
        `d'un montant de ${formatAmount(app.payment.amount, app.payment.currency)}, ` +
        `réglée le ${app.payment.paidAt ? formatDateFr(app.payment.paidAt) : "-"}.\n\n` +
        `Nous vous remercions de votre confiance.\n\n` +
        `L'équipe COORIZON`
    );
  };

  const handleInvoiceEmailSend = async () => {
    const app = invoiceEmailApp;
    if (!app?.payment?.invoiceNumber) return;
    if (!invoiceMailTo.trim()) {
      toast({
        title: "Destinataire requis",
        description: "Renseignez l'adresse email du destinataire.",
        variant: "destructive",
      });
      return;
    }
    setInvoiceSending(true);
    try {
      const doc = await buildApplicationInvoicePdf(app);
      const res = await fetch("/api/admin/applications/export-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          to: invoiceMailTo,
          subject: invoiceMailSubject,
          body: invoiceMailBody,
          filename: invoiceFilename(app.payment.invoiceNumber),
          pdfBase64: docToBase64(doc),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        toast({
          title: "Échec de l'envoi",
          description: data.error || "L'email n'a pas pu être envoyé.",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Facture envoyée",
        description: `La facture ${app.payment.invoiceNumber} a été envoyée à ${invoiceMailTo}.`,
      });
      setInvoiceEmailApp(null);
    } catch {
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de l'envoi.",
        variant: "destructive",
      });
    } finally {
      setInvoiceSending(false);
    }
  };

  const handleExportPdf = () => {
    if (filteredExportApps.length === 0) {
      toast({
        title: "Aucune candidature",
        description: "Aucune candidature ne correspond aux critères choisis.",
        variant: "destructive",
      });
      return;
    }
    setSavingPdf(true);
    try {
      const doc = buildListPdfDoc(filteredExportApps, exportFilterLabel());
      doc.save(
        `liste-candidats-coorizon-${new Date().toISOString().slice(0, 10)}.pdf`
      );
      toast({
        title: "PDF généré",
        description: `${filteredExportApps.length} candidature(s) exportée(s) en PDF.`,
      });
    } finally {
      setSavingPdf(false);
    }
  };

  const handleSendEmail = async () => {
    if (filteredExportApps.length === 0) {
      toast({
        title: "Aucune candidature",
        description: "Aucune candidature ne correspond aux critères choisis.",
        variant: "destructive",
      });
      return;
    }
    if (!mailTo.trim()) {
      toast({
        title: "Destinataire requis",
        description: "Renseignez l'adresse email du destinataire.",
        variant: "destructive",
      });
      return;
    }
    setSendingMail(true);
    try {
      const doc = buildListPdfDoc(filteredExportApps, exportFilterLabel());
      const res = await fetch("/api/admin/applications/export-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          to: mailTo,
          subject: mailSubject,
          body: mailBody,
          filename: `liste-candidats-coorizon-${new Date().toISOString().slice(0, 10)}.pdf`,
          pdfBase64: docToBase64(doc),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        toast({
          title: "Échec de l'envoi",
          description: data.error || "L'email n'a pas pu être envoyé.",
          variant: "destructive",
        });
        return;
      }
      toast({
        title: "Email envoyé",
        description: `La liste (${filteredExportApps.length} candidature(s)) a été envoyée avec le PDF en pièce jointe.`,
      });
      setShowExportDialog(false);
    } catch {
      toast({
        title: "Erreur",
        description: "Une erreur est survenue lors de l'envoi de l'email.",
        variant: "destructive",
      });
    } finally {
      setSendingMail(false);
    }
  };

  // ─── Render ────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header + sub-view toggle */}
      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-navy">
            <Send className="h-6 w-6 text-brand" />
            Candidatures
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {/* Sub-view toggle: candidatures / classes par département */}
            <div
              className="flex items-center rounded-lg border bg-muted/40 p-1"
              role="tablist"
              aria-label="Vue candidature"
            >
              <button
                type="button"
                role="tab"
                aria-selected={view === "list"}
                onClick={() => setView("list")}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  view === "list"
                    ? "bg-white text-navy shadow-sm"
                    : "text-muted-foreground hover:text-navy"
                }`}
              >
                <Send className="h-4 w-4" />
                Candidatures
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "classes"}
                onClick={() => setView("classes")}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  view === "classes"
                    ? "bg-white text-navy shadow-sm"
                    : "text-muted-foreground hover:text-navy"
                }`}
              >
                <School className="h-4 w-4" />
                Classes par département
              </button>
            </div>
            {view === "list" && (
              <>
                <Button
                  variant="outline"
                  onClick={() => void openExportDialog()}
                  className="border-brand-green/40 text-brand-green hover:bg-brand-green/10"
                >
                  <Download className="h-4 w-4" />
                  <span className="hidden sm:inline">Exporter / Envoyer la liste</span>
                  <span className="sm:hidden">Export</span>
                </Button>
                <Button onClick={() => setShowAddDialog(true)}>
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Ajouter une candidature</span>
                  <span className="sm:hidden">Ajouter</span>
                </Button>
              </>
            )}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {view === "list"
            ? "Vue globale de toutes les candidatures de la plateforme : offres d'emploi et inscriptions à la formation (candidatures payées), toutes entreprises confondues."
            : "Classes de formation organisées par département : cliquez sur un département pour créer des classes et affecter les candidats dont le forfait est validé (50 candidats maximum par classe)."}
        </p>
      </header>

      {view === "classes" ? (
        <AdminClassesView />
      ) : (
        <>
      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_auto_auto] md:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="search" className="text-xs font-medium text-muted-foreground">
                Recherche candidat
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={onSearchKeyDown}
                  placeholder="Nom, prénom ou email…"
                  className="pl-9"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="status-filter" className="text-xs font-medium text-muted-foreground">
                Statut
              </Label>
              <Select
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v as "all" | ApplicationStatus)}
              >
                <SelectTrigger id="status-filter" className="w-full md:w-56">
                  <SelectValue placeholder="Tous les statuts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  {STATUS_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="department-filter" className="text-xs font-medium text-muted-foreground">
                Département (centre)
              </Label>
              <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                <SelectTrigger id="department-filter" className="w-full md:w-52">
                  <SelectValue placeholder="Tous les départements" />
                </SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-2rem)]">
                  <SelectItem value="all">Tous les départements</SelectItem>
                  {SENEGAL_REGIONS.map((r) => (
                    <SelectGroup key={r.region}>
                      <SelectLabel>Région de {r.region}</SelectLabel>
                      {r.departments.map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button onClick={applySearch} className="bg-brand text-white hover:bg-brand/90">
                <Search className="mr-1.5 h-4 w-4" />
                Filtrer
              </Button>
              {hasActiveFilters && (
                <Button variant="outline" onClick={resetFilters}>
                  Réinitialiser
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Loading state */}
      {loading ? (
        <Card>
          <CardContent className="p-0">
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      ) : error ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Erreur</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : applications.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand/10 text-brand">
              <Inbox className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-navy">Aucune candidature</h2>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              {hasActiveFilters
                ? "Aucune candidature ne correspond à vos critères de recherche."
                : "Aucune candidature n'a encore été soumise sur la plateforme."}
            </p>
            {hasActiveFilters && (
              <Button variant="outline" className="mt-4" onClick={resetFilters}>
                Réinitialiser les filtres
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden lg:block">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Candidat</TableHead>
                    <TableHead className="hidden 2xl:table-cell">Centre</TableHead>
                    <TableHead>Offre</TableHead>
                    <TableHead className="hidden lg:table-cell">Entreprise</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead className="hidden 2xl:table-cell">Postulé le</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {applications.map((app) => (
                    <ApplicationTableRow
                      key={app.id}
                      application={app}
                      onDetails={() => setDetailApp(app)}
                      onDelete={() => setDeleteApp(app)}
                      deletePending={pendingDeleteId === app.id}
                      onAssignClass={() => setAssignApp(app)}
                    />
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Mobile cards */}
          <ul className="space-y-3 lg:hidden">
            {applications.map((app) => (
              <li key={app.id}>
                <ApplicationCardMobile
                  application={app}
                  onDetails={() => setDetailApp(app)}
                  onDelete={() => setDeleteApp(app)}
                  deletePending={pendingDeleteId === app.id}
                  onAssignClass={() => setAssignApp(app)}
                />
              </li>
            ))}
          </ul>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-col items-center gap-2">
              <p className="text-xs text-muted-foreground">
                {total} candidature{total > 1 ? "s" : ""} · Page {page} sur {totalPages}
              </p>
              <Pagination>
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        if (page > 1) setPage((p) => Math.max(1, p - 1));
                      }}
                      aria-disabled={page <= 1}
                      className={page <= 1 ? "pointer-events-none opacity-50" : ""}
                    />
                  </PaginationItem>
                  {buildPageRange(page, totalPages).map((p, idx) =>
                    p === "ellipsis" ? (
                      <PaginationItem key={`ellipsis-${idx}`}>
                        <span className="flex size-9 items-center justify-center text-muted-foreground">
                          …
                        </span>
                      </PaginationItem>
                    ) : (
                      <PaginationItem key={p}>
                        <PaginationLink
                          href="#"
                          isActive={p === page}
                          onClick={(e) => {
                            e.preventDefault();
                            setPage(p);
                          }}
                        >
                          {p}
                        </PaginationLink>
                      </PaginationItem>
                    )
                  )}
                  <PaginationItem>
                    <PaginationNext
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        if (page < totalPages) setPage((p) => Math.min(totalPages, p + 1));
                      }}
                      aria-disabled={page >= totalPages}
                      className={page >= totalPages ? "pointer-events-none opacity-50" : ""}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
        </>
      )}
        </>
      )}

      {/* Details dialog */}
      <Dialog
        open={!!detailApp}
        onOpenChange={(open) => !open && setDetailApp(null)}
      >
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto custom-scrollbar sm:max-w-4xl">
          {detailApp ? (
            <ApplicationDetailContent
              application={detailApp}
              onClose={() => setDetailApp(null)}
              onExportPdf={exportDossierPdf}
              onDownloadInvoice={handleInvoicePdfDownload}
              onEmailInvoice={openInvoiceEmail}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      {/* ─── Facture : envoi par email (forfait validé) ─────────────────── */}
      <Dialog
        open={invoiceEmailApp !== null}
        onOpenChange={(open) => {
          if (!open && !invoiceSending) setInvoiceEmailApp(null);
        }}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-brand" />
              Envoyer la facture par email
            </DialogTitle>
            <DialogDescription>
              {invoiceEmailApp?.payment?.invoiceNumber
                ? `Facture ${invoiceEmailApp.payment.invoiceNumber} — le PDF sera joint à l'email.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="invoice-mail-to">Destinataire</Label>
              <Input
                id="invoice-mail-to"
                type="email"
                value={invoiceMailTo}
                onChange={(e) => setInvoiceMailTo(e.target.value)}
                placeholder="candidat@exemple.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invoice-mail-subject">Objet</Label>
              <Input
                id="invoice-mail-subject"
                value={invoiceMailSubject}
                onChange={(e) => setInvoiceMailSubject(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invoice-mail-body">Message</Label>
              <Textarea
                id="invoice-mail-body"
                rows={6}
                value={invoiceMailBody}
                onChange={(e) => setInvoiceMailBody(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              disabled={invoiceSending}
              onClick={() => setInvoiceEmailApp(null)}
            >
              Annuler
            </Button>
            <Button onClick={() => void handleInvoiceEmailSend()} disabled={invoiceSending}>
              {invoiceSending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              Envoyer la facture
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Delete confirmation ─────────────────────────────────────────── */}
      <AlertDialog
        open={deleteApp !== null}
        onOpenChange={(open) => {
          if (!open && pendingDeleteId === null) setDeleteApp(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-italian-red" />
              Supprimer cette candidature ?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteApp && (
                <>
                  Vous êtes sur le point de supprimer définitivement la
                  candidature de{" "}
                  <span className="font-semibold text-ink">
                    {fullNameOf(deleteApp.candidate)}
                  </span>{" "}
                  pour « {deleteApp.jobOffer.title} ».{" "}
                  {isFormation(deleteApp)
                    ? "L'inscription au Forfait Formation associée sera également supprimée."
                    : "L'historique et les entretiens liés seront supprimés."}{" "}
                  Cette action est irréversible.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pendingDeleteId !== null}>
              Annuler
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleDeleteApplication();
              }}
              disabled={pendingDeleteId !== null}
              className="bg-italian-red text-white hover:bg-italian-red/90 focus-visible:ring-italian-red/40"
            >
              {pendingDeleteId !== null ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Suppression…
                </>
              ) : (
                <>
                  <Trash2 className="mr-1.5 h-4 w-4" />
                  Supprimer définitivement
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ─── Add application dialog ─────────────────────────────────────── */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-navy">
              <Plus className="h-5 w-5 text-brand" />
              Ajouter une candidature
            </DialogTitle>
            <DialogDescription>
              Les candidatures sont créées par les candidats depuis leur
              espace lorsqu'ils postulent à une offre.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm text-muted-foreground">
            <p>
              En tant qu'administrateur, vous pouvez consulter et gérer
              toutes les candidatures, mais la création d'une candidature
              relève du candidat : il choisit une offre publiée, rédige sa
              lettre de motivation et soumet sa candidature depuis son espace
              personnel.
            </p>
            <p>
              Les candidatures soumises apparaissent automatiquement dans
              cette interface et vous pouvez suivre leur statut, leur
              candidat et l'offre associée.
            </p>
          </div>

          <DialogFooter>
            <Button onClick={() => setShowAddDialog(false)}>
              J'ai compris
              <ArrowRight className="h-4 w-4" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Export / send-by-email dialog ───────────────────────────────── */}
      <Dialog open={showExportDialog} onOpenChange={setShowExportDialog}>
        <DialogContent className="max-h-[92vh] overflow-y-auto custom-scrollbar sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-navy">
              <Download className="h-5 w-5 text-brand" />
              Exporter / envoyer les candidatures
            </DialogTitle>
            <DialogDescription>
              Choisissez les candidats par centre de formation, par date
              d'inscription ou un candidat précis (laissez « Tous » pour tout
              inclure), puis générez un PDF ou envoyez la liste par email.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Selection filters */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">
                  Centre de formation
                </Label>
                <Select value={exportCentre} onValueChange={setExportCentre}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Tous les centres" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    <SelectItem value="all">Tous les centres</SelectItem>
                    {exportCentres.map((d) => (
                      <SelectItem key={d} value={d}>
                        Centre de {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">
                  Date d'inscription / formation
                </Label>
                <Select value={exportDate} onValueChange={setExportDate}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Toutes les dates" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    <SelectItem value="all">Toutes les dates</SelectItem>
                    {exportDates.map((d) => (
                      <SelectItem key={d} value={d}>
                        {formatDateFr(d)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">
                  Candidat
                </Label>
                <Select value={exportCandidate} onValueChange={setExportCandidate}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Tous les candidats" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    <SelectItem value="all">Tous les candidats</SelectItem>
                    {exportCandidates.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2">
              <p className="text-sm text-muted-foreground">
                {loadingAll ? (
                  "Chargement des candidatures…"
                ) : (
                  <>
                    <span className="font-semibold text-ink">
                      {filteredExportApps.length}
                    </span>{" "}
                    candidature{filteredExportApps.length > 1 ? "s" : ""} sélectionnée
                    {filteredExportApps.length > 1 ? "s" : ""} sur {allApps.length}
                  </>
                )}
              </p>
              {exportCandidate !== "all" &&
                exportCentre === "all" &&
                exportDate === "all" && (
                  <Badge variant="outline" className="font-normal">
                    1 candidat
                  </Badge>
                )}
            </div>

            {/* Output mode */}
            <div className="space-y-2">
              <Label className="text-xs font-medium text-muted-foreground">
                Mode d'envoi
              </Label>
              <RadioGroup
                value={exportMode}
                onValueChange={(v) => setExportMode(v as "pdf" | "email")}
                className="grid grid-cols-1 gap-2 sm:grid-cols-2"
              >
                <Label
                  htmlFor="mode-pdf"
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                    exportMode === "pdf"
                      ? "border-brand bg-brand/5"
                      : "border-border hover:bg-accent/40"
                  )}
                >
                  <RadioGroupItem value="pdf" id="mode-pdf" className="mt-0.5" />
                  <span className="space-y-1">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                      <Download className="h-4 w-4" />
                      Télécharger en PDF
                    </span>
                    <span className="block text-xs font-normal text-muted-foreground">
                      Le fichier PDF est enregistré sur votre ordinateur.
                    </span>
                  </span>
                </Label>
                <Label
                  htmlFor="mode-email"
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                    exportMode === "email"
                      ? "border-brand bg-brand/5"
                      : "border-border hover:bg-accent/40"
                  )}
                >
                  <RadioGroupItem value="email" id="mode-email" className="mt-0.5" />
                  <span className="space-y-1">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                      <Mail className="h-4 w-4" />
                      Envoyer par email
                    </span>
                    <span className="block text-xs font-normal text-muted-foreground">
                      Le PDF est joint à l'email du destinataire.
                    </span>
                  </span>
                </Label>
              </RadioGroup>
            </div>

            {/* Email compose window */}
            {exportMode === "email" && (
              <div className="space-y-3 rounded-lg border border-border bg-card p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Mail className="h-3.5 w-3.5" />
                  Fenêtre d'envoi — PDF joint automatiquement
                </p>
                <div className="space-y-1.5">
                  <Label htmlFor="export-mail-to" className="text-xs">
                    Destinataire(s) *
                  </Label>
                  <Input
                    id="export-mail-to"
                    type="text"
                    value={mailTo}
                    onChange={(e) => setMailTo(e.target.value)}
                    placeholder="destinataire@exemple.com, autre@exemple.com"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="export-mail-subject" className="text-xs">
                    Objet
                  </Label>
                  <Input
                    id="export-mail-subject"
                    value={mailSubject}
                    onChange={(e) => setMailSubject(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="export-mail-body" className="text-xs">
                    Contenu du mail
                  </Label>
                  <Textarea
                    id="export-mail-body"
                    rows={7}
                    value={mailBody}
                    onChange={(e) => setMailBody(e.target.value)}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Pièce jointe : liste-candidats-coorizon-
                  {new Date().toISOString().slice(0, 10)}.pdf (généré
                  automatiquement à partir de la sélection).
                </p>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowExportDialog(false)}
              disabled={savingPdf || sendingMail}
            >
              Annuler
            </Button>
            {exportMode === "pdf" ? (
              <Button
                onClick={handleExportPdf}
                disabled={loadingAll || savingPdf}
                className="bg-brand-green text-white hover:bg-brand-green/90"
              >
                {savingPdf ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    Génération…
                  </>
                ) : (
                  <>
                    <Download className="mr-1.5 h-4 w-4" />
                    Générer le PDF
                  </>
                )}
              </Button>
            ) : (
              <Button
                onClick={() => void handleSendEmail()}
                disabled={loadingAll || sendingMail}
                className="bg-brand text-white hover:bg-brand/90"
              >
                {sendingMail ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    Envoi en cours…
                  </>
                ) : (
                  <>
                    <Mail className="mr-1.5 h-4 w-4" />
                    Envoyer l'email
                  </>
                )}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Affectation à une classe (candidature formation) ────────────── */}
      {assignApp && (
        <ClassAssignDialog
          open={assignApp !== null}
          onOpenChange={(open) => !open && setAssignApp(null)}
          candidateUserId={assignApp.candidateId}
          candidateName={fullNameOf(assignApp.candidate)}
          candidateDepartment={assignApp.candidate.candidateProfile?.department ?? null}
          currentClass={assignApp.candidate.candidateProfile?.trainingClass ?? null}
          paymentValidated={assignApp.status === "FormationPaid"}
          onAssigned={() => void fetchApplications()}
        />
      )}
    </div>
  );
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function buildPageRange(
  current: number,
  total: number
): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const range: Array<number | "ellipsis"> = [];
  range.push(1);
  if (current > 3) range.push("ellipsis");
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let p = start; p <= end; p++) range.push(p);
  if (current < total - 2) range.push("ellipsis");
  range.push(total);
  return range;
}

// ─── Desktop table row ─────────────────────────────────────────────────────

interface ApplicationRowProps {
  application: ApplicationListItem;
  onDetails: () => void;
  onDelete?: () => void;
  deletePending?: boolean;
  onAssignClass?: () => void;
}

function ApplicationTableRow({
  application,
  onDetails,
  onDelete,
  deletePending,
  onAssignClass,
}: ApplicationRowProps) {
  const meta = getStatusMeta(application.status);
  const candidate = application.candidate;
  const fullName =
    `${candidate.firstName ?? ""} ${candidate.lastName ?? ""}`.trim() || "Candidat";
  const initials = (
    (candidate.firstName?.[0] ?? "") + (candidate.lastName?.[0] ?? "")
  ).toUpperCase();

  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-xs font-semibold text-brand">
            {initials || <Users className="h-4 w-4" />}
          </div>
          <div className="min-w-0 max-w-[150px]">
            <div className="truncate font-medium text-navy">{fullName}</div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Mail className="h-3 w-3 shrink-0" />
              <span className="truncate">{candidate.email}</span>
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell className="hidden 2xl:table-cell">
        {application.candidate.candidateProfile?.department ? (
          <div className="flex flex-col items-start gap-1">
            <Badge className="bg-brand-green text-white border border-brand-green">
              Centre de {application.candidate.candidateProfile.department}
            </Badge>
            {application.candidate.candidateProfile.trainingClass && (
              <Badge className="bg-brand/10 text-brand border border-brand/30">
                <School className="mr-1 h-3 w-3" />
                {application.candidate.candidateProfile.trainingClass.name}
              </Badge>
            )}
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1.5">
          {isFormation(application) ? (
            <GraduationCap className="h-3.5 w-3.5 shrink-0 text-brand-green" />
          ) : (
            <Briefcase className="h-3.5 w-3.5 shrink-0 text-brand" />
          )}
          <span className="max-w-[200px] truncate text-sm text-navy" title={application.jobOffer.title}>
            {application.jobOffer.title}
          </span>
        </div>
        {isFormation(application) && application.payment ? (
          <div
            className="mt-0.5 max-w-[200px] truncate text-xs font-medium text-brand-green"
            title={`${formatAmount(application.payment.amount, application.payment.currency)}${application.payment.invoiceNumber ? ` · Fact. ${application.payment.invoiceNumber}` : ""}`}
          >
            {formatAmount(application.payment.amount, application.payment.currency)}
            {application.payment.invoiceNumber ? ` · Fact. ${application.payment.invoiceNumber}` : ""}
          </div>
        ) : application.jobOffer.city ? (
          <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="h-3 w-3" />
            {application.jobOffer.city}
          </div>
        ) : null}
      </TableCell>
      <TableCell className="hidden lg:table-cell">
        <div className="flex items-center gap-1.5">
          <Building2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="max-w-[120px] truncate text-sm" title={application.jobOffer.company.legalName}>
            {application.jobOffer.company.legalName}
          </span>
        </div>
      </TableCell>
      <TableCell>
        <Badge className={`px-2.5 py-1 text-xs font-medium ${meta.className}`}>
          <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${meta.dotClassName}`} />
          {meta.label}
        </Badge>
      </TableCell>
      <TableCell className="hidden 2xl:table-cell">
        <div className="text-sm text-muted-foreground">
          {formatDateFr(application.createdAt)}
        </div>
      </TableCell>
      <TableCell className="text-right">
        <div className="flex items-center justify-end gap-1.5">
          {isFormation(application) && onAssignClass && (
            <Button
              size="sm"
              variant="outline"
              onClick={onAssignClass}
              title="Affecter ce candidat à une classe de son département"
              className="border-brand/40 text-brand hover:bg-brand/5"
            >
              <School className="h-3.5 w-3.5" />
              Classe
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={onDetails} title="Voir les détails de la candidature">
            <Eye className="h-3.5 w-3.5" />
            Détails
          </Button>
          {onDelete && (
            <Button
              size="sm"
              variant="outline"
              onClick={onDelete}
              disabled={deletePending}
              title="Supprimer cette candidature"
              className="text-italian-red hover:bg-italian-red/5 hover:text-italian-red"
            >
              {deletePending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Supprimer
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

// ─── Mobile card ───────────────────────────────────────────────────────────

function ApplicationCardMobile({
  application,
  onDetails,
  onDelete,
  deletePending,
  onAssignClass,
}: ApplicationRowProps) {
  const meta = getStatusMeta(application.status);
  const candidate = application.candidate;
  const fullName =
    `${candidate.firstName ?? ""} ${candidate.lastName ?? ""}`.trim() || "Candidat";
  const initials = (
    (candidate.firstName?.[0] ?? "") + (candidate.lastName?.[0] ?? "")
  ).toUpperCase();

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/10 text-xs font-semibold text-brand">
              {initials || <Users className="h-4 w-4" />}
            </div>
            <div className="min-w-0">
              <h3 className="truncate font-semibold text-navy">{fullName}</h3>
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Mail className="h-3 w-3" />
                <span className="truncate">{candidate.email}</span>
              </div>
            </div>
          </div>
          <Badge className={`px-2 py-1 text-[10px] font-medium ${meta.className}`}>
            <span className={`mr-1 inline-block h-1.5 w-1.5 rounded-full ${meta.dotClassName}`} />
            {meta.label}
          </Badge>
        </div>

        {candidate.candidateProfile?.department && (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge className="bg-brand-green text-white border border-brand-green">
              <Home className="mr-1 h-3 w-3" />
              Centre de {candidate.candidateProfile.department}
            </Badge>
            {candidate.candidateProfile.trainingClass && (
              <Badge className="bg-brand/10 text-brand border border-brand/30">
                <School className="mr-1 h-3 w-3" />
                {candidate.candidateProfile.trainingClass.name}
              </Badge>
            )}
          </div>
        )}

        <div className="space-y-1 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            {isFormation(application) ? (
              <GraduationCap className="h-3 w-3 text-brand-green" />
            ) : (
              <Briefcase className="h-3 w-3 text-brand" />
            )}
            <span className="truncate text-navy">{application.jobOffer.title}</span>
          </div>
          {isFormation(application) && application.payment ? (
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3 w-3" />
              <span className="font-medium text-brand-green">
                {formatAmount(application.payment.amount, application.payment.currency)}
              </span>
            </div>
          ) : null}
          <div className="flex items-center gap-1.5">
            <Building2 className="h-3 w-3" />
            <span className="truncate">{application.jobOffer.company.legalName}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3 w-3" />
            Postulé le {formatDateFr(application.createdAt)}
          </div>
        </div>

        <Separator />
        <div className="flex flex-wrap gap-2">
          {isFormation(application) && onAssignClass && (
            <Button
              size="sm"
              variant="outline"
              onClick={onAssignClass}
              className="flex-1 border-brand/40 text-brand hover:bg-brand/5"
            >
              <School className="mr-1.5 h-3.5 w-3.5" />
              Classe
            </Button>
          )}
          <Button size="sm" variant="outline" className="flex-1" onClick={onDetails}>
            <Eye className="mr-1.5 h-3.5 w-3.5" />
            Voir détails
          </Button>
          {onDelete && (
            <Button
              size="sm"
              variant="outline"
              onClick={onDelete}
              disabled={deletePending}
              className="flex-1 text-italian-red hover:bg-italian-red/5 hover:text-italian-red"
            >
              {deletePending ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              )}
              Supprimer
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Detail dialog content ─────────────────────────────────────────────────

function ApplicationDetailContent({
  application,
  onClose,
  onExportPdf,
  onDownloadInvoice,
  onEmailInvoice,
}: {
  application: ApplicationListItem;
  onClose: () => void;
  onExportPdf: (app: ApplicationListItem) => void;
  onDownloadInvoice: (app: ApplicationListItem) => void;
  onEmailInvoice: (app: ApplicationListItem) => void;
}) {
  const meta = getStatusMeta(application.status);
  const candidate = application.candidate;
  const profile = candidate.candidateProfile;
  const offer = application.jobOffer;
  const company = offer.company;
  const fullName =
    `${candidate.firstName ?? ""} ${candidate.lastName ?? ""}`.trim() || "Candidat";
  const initials = (
    (candidate.firstName?.[0] ?? "") + (candidate.lastName?.[0] ?? "")
  ).toUpperCase();

  // ─── Full candidate detail (identity + documents) ──────────────────────
  const [candidateDetail, setCandidateDetail] =
    React.useState<AdminCandidateDetail | null>(null);
  const [candidateDetailLoading, setCandidateDetailLoading] =
    React.useState(true);
  const [candidateDetailError, setCandidateDetailError] =
    React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setCandidateDetail(null);
    setCandidateDetailError(null);
    setCandidateDetailLoading(true);
    (async () => {
      try {
        const res = await fetch(
          `/api/admin/candidates/${application.candidateId}`,
          { credentials: "include" }
        );
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          user?: AdminCandidateDetail;
        };
        if (!res.ok || !data.user) {
          throw new Error(
            data.error || "Impossible de charger le détail du candidat."
          );
        }
        if (!cancelled) setCandidateDetail(data.user);
      } catch (e) {
        if (!cancelled) {
          setCandidateDetailError(
            e instanceof Error ? e.message : "Erreur de chargement."
          );
        }
      } finally {
        if (!cancelled) setCandidateDetailLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [application.candidateId]);

  const detailProfile = candidateDetail?.candidateProfile ?? null;
  const centre = detailProfile?.department ?? profile?.department ?? null;
  const emploiDemande =
    detailProfile?.desiredJob ?? profile?.desiredJob ?? detailProfile?.profession ?? profile?.profession ?? null;
  const dateOfBirth = detailProfile?.dateOfBirth ?? null;
  const nationality = detailProfile?.nationality ?? null;

  return (
    <div className="space-y-5">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-3 text-xl text-navy">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand/10 text-sm font-semibold text-brand">
            {initials || <Users className="h-5 w-5" />}
          </span>
          {fullName}
        </DialogTitle>
        <DialogDescription className="flex flex-wrap items-center gap-2">
          <Badge className={`px-2.5 py-1 text-xs font-semibold ${meta.className}`}>
            {meta.label}
          </Badge>
          <span className="text-foreground">{offer.title}</span>
        </DialogDescription>
      </DialogHeader>

      {/* Candidate profile — full info */}
      <section className="space-y-2">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-navy">
          <Users className="h-4 w-4 text-brand" />
          Informations du candidat
        </h4>
        <div className="grid grid-cols-1 gap-2 rounded-md border bg-card p-3 text-sm sm:grid-cols-2">
          <div className="flex items-center gap-2">
            <User className="h-3.5 w-3.5 text-brand" />
            <div>
              <div className="text-xs uppercase text-muted-foreground">Nom complet</div>
              <span className="font-semibold text-navy">{fullName}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 text-brand" />
            <div>
              <div className="text-xs uppercase text-muted-foreground">Date de naissance</div>
              <span className="text-foreground">
                {dateOfBirth ? formatDateFr(dateOfBirth) : "Non renseignée"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Mail className="h-3.5 w-3.5 text-brand" />
            <div className="min-w-0">
              <div className="text-xs uppercase text-muted-foreground">Email</div>
              <span className="break-all text-foreground">{candidate.email}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Phone className="h-3.5 w-3.5 text-brand" />
            <div>
              <div className="text-xs uppercase text-muted-foreground">Téléphone</div>
              <span className="text-foreground">
                {candidateDetail?.phone ?? candidate.phone ?? "Non renseigné"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Globe className="h-3.5 w-3.5 text-brand" />
            <div>
              <div className="text-xs uppercase text-muted-foreground">Nationalité</div>
              <span className="text-foreground">
                {nationality ?? detailProfile?.residenceCountry ?? "Non renseignée"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 text-brand" />
            <div>
              <div className="text-xs uppercase text-muted-foreground">Ville</div>
              <span className="text-foreground">
                {detailProfile?.city ?? profile?.city ?? "Non renseignée"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Home className="h-3.5 w-3.5 text-brand-green" />
            <div>
              <div className="text-xs uppercase text-muted-foreground">Centre de formation</div>
              <span
                className={cn(
                  "font-semibold",
                  centre ? "text-brand-green" : "text-muted-foreground"
                )}
              >
                {centre ? `Centre de ${centre}` : "Non renseigné"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Briefcase className="h-3.5 w-3.5 text-brand" />
            <div>
              <div className="text-xs uppercase text-muted-foreground">Emploi demandé</div>
              <span className="text-foreground">
                {emploiDemande ?? "Non renseigné"}
              </span>
            </div>
          </div>
          {(detailProfile?.profession ?? profile?.profession) && (
            <div className="flex items-center gap-2">
              <Briefcase className="h-3.5 w-3.5 text-brand" />
              <div>
                <div className="text-xs uppercase text-muted-foreground">Profession</div>
                <span className="text-foreground">
                  {detailProfile?.profession ?? profile?.profession}
                </span>
              </div>
            </div>
          )}
          {(detailProfile?.sector ?? profile?.sector) && (
            <div className="flex items-center gap-2">
              <Building2 className="h-3.5 w-3.5 text-brand" />
              <div>
                <div className="text-xs uppercase text-muted-foreground">Secteur</div>
                <span className="text-foreground">
                  {detailProfile?.sector ?? profile?.sector}
                </span>
              </div>
            </div>
          )}
          {(detailProfile?.educationLevel ?? profile?.educationLevel) && (
            <div className="flex items-center gap-2">
              <GraduationCap className="h-3.5 w-3.5 text-brand" />
              <div>
                <div className="text-xs uppercase text-muted-foreground">Niveau d'études</div>
                <span className="text-foreground">
                  {detailProfile?.educationLevel ?? profile?.educationLevel}
                </span>
              </div>
            </div>
          )}
          {(detailProfile?.italianLevel ?? profile?.italianLevel) && (
            <div className="flex items-center gap-2">
              <GraduationCap className="h-3.5 w-3.5 text-brand" />
              <div>
                <div className="text-xs uppercase text-muted-foreground">Niveau d'italien</div>
                <span className="text-foreground">
                  {detailProfile?.italianLevel ?? profile?.italianLevel}
                </span>
              </div>
            </div>
          )}
          {(detailProfile?.preferredItalianRegion ?? profile?.preferredItalianRegion) && (
            <div className="flex items-center gap-2">
              <Plane className="h-3.5 w-3.5 text-brand" />
              <div>
                <div className="text-xs uppercase text-muted-foreground">
                  Région italienne souhaitée
                </div>
                <span className="text-foreground">
                  {detailProfile?.preferredItalianRegion ??
                    profile?.preferredItalianRegion}
                </span>
              </div>
            </div>
          )}
          {detailProfile?.availability && (
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-brand" />
              <div>
                <div className="text-xs uppercase text-muted-foreground">Disponibilité</div>
                <span className="text-foreground">{detailProfile.availability}</span>
              </div>
            </div>
          )}
          {detailProfile?.geographicMobility && (
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-brand" />
              <div>
                <div className="text-xs uppercase text-muted-foreground">
                  Mobilité géographique
                </div>
                <span className="text-foreground">
                  {detailProfile.geographicMobility}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ─── Documents téléchargés ───────────────────────────────────────── */}
      <section className="space-y-2">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-navy">
          <FileText className="h-4 w-4 text-brand" />
          Documents téléchargés
        </h4>
        {candidateDetailLoading ? (
          <div className="space-y-2 rounded-md border bg-card p-3">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-5 w-1/2" />
          </div>
        ) : candidateDetailError ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{candidateDetailError}</AlertDescription>
          </Alert>
        ) : !candidateDetail || candidateDetail.documents.length === 0 ? (
          <div className="rounded-md border border-dashed bg-card p-4 text-sm text-muted-foreground">
            Aucun document téléchargé par ce candidat pour le moment.
          </div>
        ) : (
          <ul className="space-y-2">
            {candidateDetail.documents.map((doc) => {
              const status = docStatusMeta(doc.status);
              const size = formatFileSize(doc.sizeBytes);
              return (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center gap-2 rounded-md border bg-card p-3 text-sm"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand/10 text-brand">
                    <FileText className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-navy">
                      {docTypeLabel(doc.type)}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {doc.fileName}
                      {size ? ` · ${size}` : ""} · {formatDateFr(doc.createdAt)}
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn("shrink-0 px-2 py-0.5 text-xs", status.className)}
                  >
                    {status.label}
                  </Badge>
                  <a
                    href={`/api/admin/documents/${doc.id}/download`}
                    className="shrink-0"
                    download
                  >
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-brand/40 text-brand hover:bg-brand/10"
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Télécharger
                    </Button>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Offer details */}
      <section className="space-y-2">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-navy">
          {isFormation(application) ? (
            <GraduationCap className="h-4 w-4 text-brand-green" />
          ) : (
            <Briefcase className="h-4 w-4 text-brand" />
          )}
          {isFormation(application) ? "Formation souscrite" : "Offre visée"}
        </h4>
        <div className="grid grid-cols-1 gap-2 rounded-md border bg-card p-3 text-sm sm:grid-cols-2">
          <div>
            <div className="text-xs uppercase text-muted-foreground">Intitulé</div>
            <div className="text-navy">{offer.title}</div>
          </div>
          <div>
            <div className="text-xs uppercase text-muted-foreground">Entreprise</div>
            <div className="text-navy">{company.legalName}</div>
          </div>
          {offer.city && (
            <div>
              <div className="text-xs uppercase text-muted-foreground">Ville</div>
              <div className="text-navy">{offer.city}</div>
            </div>
          )}
        </div>
      </section>

      {/* Formation payment details */}
      {isFormation(application) && application.payment && (
        <section className="space-y-2">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-navy">
            <GraduationCap className="h-4 w-4 text-brand-green" />
            Paiement de la formation
          </h4>
          <div className="grid grid-cols-1 gap-2 rounded-md border border-brand-green/30 bg-brand-green/5 p-3 text-sm sm:grid-cols-2">
            <div>
              <div className="text-xs uppercase text-muted-foreground">Montant</div>
              <div className="font-semibold text-brand-green">
                {formatAmount(application.payment.amount, application.payment.currency)}
              </div>
            </div>
            <div>
              <div className="text-xs uppercase text-muted-foreground">Statut du paiement</div>
              <div className={application.status === "FormationPaid" ? "font-semibold text-brand-green" : "font-semibold text-amber-700"}>
                {application.status === "FormationPaid" ? "Payée" : "En attente de paiement"}
              </div>
            </div>
            {application.payment.invoiceNumber && (
              <div>
                <div className="text-xs uppercase text-muted-foreground">Facture</div>
                <div className="text-navy">{application.payment.invoiceNumber}</div>
              </div>
            )}
            {application.payment.paidAt && (
              <div>
                <div className="text-xs uppercase text-muted-foreground">Payée le</div>
                <div className="flex items-center gap-1.5 text-navy">
                  <Calendar className="h-3.5 w-3.5 text-brand-green" />
                  {formatDateTimeFr(application.payment.paidAt)}
                </div>
              </div>
            )}
          </div>
          {application.status === "FormationPaid" && application.payment.invoiceNumber && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                className="border-brand/40 text-brand hover:bg-brand/10"
                onClick={() => onDownloadInvoice(application)}
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Télécharger la facture PDF
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="border-brand/40 text-brand hover:bg-brand/10"
                onClick={() => onEmailInvoice(application)}
              >
                <Mail className="mr-1.5 h-3.5 w-3.5" />
                Envoyer par email
              </Button>
            </div>
          )}
        </section>
      )}

      {/* Cover letter */}
      {application.coverLetter && (
        <section className="space-y-2">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-navy">
            <FileText className="h-4 w-4 text-brand" />
            Lettre de motivation
          </h4>
          <div className="rounded-md border bg-card p-3 text-sm whitespace-pre-wrap text-foreground">
            {application.coverLetter}
          </div>
        </section>
      )}

      {/* Recruiter note */}
      {application.recruiterNote && (
        <section className="space-y-2">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-navy">
            <MessageSquare className="h-4 w-4 text-amber-600" />
            Note de l'entreprise
          </h4>
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 whitespace-pre-wrap">
            {application.recruiterNote}
          </div>
        </section>
      )}

      {/* Rejection reason */}
      {application.status === "Rejected" && application.rejectionReason && (
        <section className="space-y-2">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-navy">
            <XCircle className="h-4 w-4 text-italian-red" />
            Motif du refus
          </h4>
          <div className="rounded-md border border-italian-red/30 bg-italian-red/5 p-3 text-sm text-italian-red whitespace-pre-wrap">
            {application.rejectionReason}
          </div>
        </section>
      )}

      {/* Dates */}
      <Separator />
      <section className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div>
          <div className="text-xs uppercase text-muted-foreground">Candidature envoyée</div>
          <div className="flex items-center gap-1.5 text-navy">
            <Calendar className="h-3.5 w-3.5 text-brand" />
            {formatDateTimeFr(application.createdAt)}
          </div>
        </div>
        <div>
          <div className="text-xs uppercase text-muted-foreground">Dernière mise à jour</div>
          <div className="flex items-center gap-1.5 text-navy">
            <Calendar className="h-3.5 w-3.5 text-brand" />
            {formatDateTimeFr(application.updatedAt)}
          </div>
        </div>
      </section>

      <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:justify-between">
        <Button
          variant="outline"
          className="border-brand-green/40 text-brand-green hover:bg-brand-green/10"
          onClick={() => onExportPdf(application)}
        >
          <Download className="mr-1.5 h-4 w-4" />
          Exporter le dossier (PDF)
        </Button>
        <Button variant="outline" onClick={onClose}>
          Fermer
        </Button>
      </DialogFooter>
    </div>
  );
}
