"use client";

import * as React from "react";
import {
  School,
  Plus,
  Users,
  ChevronLeft,
  Loader2,
  Trash2,
  Pencil,
  UserPlus,
  UserMinus,
  MapPin,
  AlertCircle,
  Inbox,
  Search,
  GraduationCap,
  Upload,
  Download,
  FileText,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { SENEGAL_REGIONS } from "@/lib/senegal-data";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

// ─── Types ─────────────────────────────────────────────────────────────────

export interface TrainingClassItem {
  id: string;
  name: string;
  department: string;
  capacity: number;
  memberCount: number;
  createdAt: string;
}

interface ClassMemberItem {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  phone: string | null;
  department: string | null;
  paymentStatus: string | null;
  invoiceNumber: string | null;
  paidAt: string | null;
  assignedAt: string | null;
}

interface ClassStudentItem {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  reference: string | null;
  source: string; // manual | import_csv | import_docx
  createdAt: string;
}

interface ImportDuplicateItem {
  student: {
    firstName: string;
    lastName: string;
    phone: string | null;
    reference: string | null;
  };
  reason: string;
}

interface ImportInvalidItem {
  line: number;
  preview: string;
  reason: string;
}

interface ImportReportResponse {
  ok: boolean;
  fileName: string;
  totalRows: number;
  imported: ClassStudentItem[];
  importedCount: number;
  duplicates: ImportDuplicateItem[];
  duplicatesCount: number;
  invalid: ImportInvalidItem[];
  invalidCount: number;
  occupancy: number;
  capacity: number;
}

interface EligibleCandidateItem {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  phone: string | null;
  department: string | null;
  paidAt: string | null;
  invoiceNumber: string | null;
  currentClass: { id: string; name: string; department: string } | null;
}

interface ClassesResponse {
  classes: TrainingClassItem[];
}

interface ClassDetailResponse {
  class: TrainingClassItem;
  members: ClassMemberItem[];
  students: ClassStudentItem[];
}

interface EligibleResponse {
  candidates: EligibleCandidateItem[];
}

function formatDateFr(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function fullNameOf(m: { firstName: string | null; lastName: string | null }): string {
  return `${m.firstName ?? ""} ${m.lastName ?? ""}`.trim() || "Candidat";
}

function studentSourceBadge(source: string): { label: string; className: string } {
  switch (source) {
    case "import_csv":
      return { label: "CSV", className: "bg-brand/10 text-brand border border-brand/30" };
    case "import_docx":
      return { label: "Word", className: "bg-emerald-100 text-emerald-800 border border-emerald-300" };
    default:
      return { label: "Manuel", className: "bg-muted text-muted-foreground border border-border" };
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// AdminClassesView — "Classes par département" sub-view of the Candidature
// tab. Overview of the 46 departments → click a department → its classes →
// click a class → its candidates (max 50 per class).
// ═══════════════════════════════════════════════════════════════════════════

export function AdminClassesView() {
  const { toast } = useToast();

  const [classes, setClasses] = React.useState<TrainingClassItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [selectedDepartment, setSelectedDepartment] = React.useState<string | null>(null);
  const [deptSearch, setDeptSearch] = React.useState("");

  // Create dialog
  const [showCreate, setShowCreate] = React.useState(false);
  const [createName, setCreateName] = React.useState("");
  const [createDepartment, setCreateDepartment] = React.useState<string>("");
  const [createCapacity, setCreateCapacity] = React.useState("50");
  const [creating, setCreating] = React.useState(false);

  // Detail dialog
  const [detail, setDetail] = React.useState<TrainingClassItem | null>(null);
  const [detailMembers, setDetailMembers] = React.useState<ClassMemberItem[]>([]);
  const [loadingDetail, setLoadingDetail] = React.useState(false);
  const [eligible, setEligible] = React.useState<EligibleCandidateItem[]>([]);
  const [assignUserId, setAssignUserId] = React.useState("");
  const [assigning, setAssigning] = React.useState(false);
  const [removingUserId, setRemovingUserId] = React.useState<string | null>(null);

  // Imported students (CSV / Word / manual)
  const [detailStudents, setDetailStudents] = React.useState<ClassStudentItem[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = React.useState(false);
  const [importReport, setImportReport] = React.useState<ImportReportResponse | null>(null);

  // Manual add student
  const [showAddStudent, setShowAddStudent] = React.useState(false);
  const [addFirstName, setAddFirstName] = React.useState("");
  const [addLastName, setAddLastName] = React.useState("");
  const [addPhone, setAddPhone] = React.useState("");
  const [addingStudent, setAddingStudent] = React.useState(false);
  const [removingStudentId, setRemovingStudentId] = React.useState<string | null>(null);

  // Edit dialog
  const [editTarget, setEditTarget] = React.useState<TrainingClassItem | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editCapacity, setEditCapacity] = React.useState("50");
  const [savingEdit, setSavingEdit] = React.useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = React.useState<TrainingClassItem | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  // ─── Data loading ────────────────────────────────────────────────────────
  const loadClasses = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/classes", { credentials: "include" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Échec du chargement des classes.");
      }
      const data = (await res.json()) as ClassesResponse;
      setClasses(data.classes);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  const openDetail = async (c: TrainingClassItem) => {
    setDetail(c);
    setAssignUserId("");
    setLoadingDetail(true);
    setDetailMembers([]);
    setEligible([]);
    try {
      const [detailRes, eligibleRes] = await Promise.all([
        fetch(`/api/admin/classes/${c.id}`, { credentials: "include" }),
        fetch(
          `/api/admin/classes/eligible?department=${encodeURIComponent(c.department)}`,
          { credentials: "include" }
        ),
      ]);
      if (!detailRes.ok) {
        const data = (await detailRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Échec du chargement de la classe.");
      }
      const detailData = (await detailRes.json()) as ClassDetailResponse;
      setDetail(detailData.class);
      setDetailMembers(detailData.members);
      setDetailStudents(detailData.students ?? []);
      if (eligibleRes.ok) {
        const eligibleData = (await eligibleRes.json()) as EligibleResponse;
        setEligible(eligibleData.candidates);
      }
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
      setDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  const refreshDetail = async (classId: string, department: string) => {
    const [detailRes, eligibleRes] = await Promise.all([
      fetch(`/api/admin/classes/${classId}`, { credentials: "include" }),
      fetch(
        `/api/admin/classes/eligible?department=${encodeURIComponent(department)}`,
        { credentials: "include" }
      ),
    ]);
    if (detailRes.ok) {
      const detailData = (await detailRes.json()) as ClassDetailResponse;
      setDetail(detailData.class);
      setDetailMembers(detailData.members);
      setDetailStudents(detailData.students ?? []);
    }
    if (eligibleRes.ok) {
      const eligibleData = (await eligibleRes.json()) as EligibleResponse;
      setEligible(eligibleData.candidates);
    }
    await loadClasses();
  };

  // ─── Create class ────────────────────────────────────────────────────────
  const openCreateDialog = (department?: string) => {
    setCreateName("");
    setCreateDepartment(department ?? selectedDepartment ?? "");
    setCreateCapacity("50");
    setShowCreate(true);
  };

  const handleCreate = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/admin/classes", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: createName,
          department: createDepartment,
          capacity: createCapacity === "" ? undefined : Number(createCapacity),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        class?: TrainingClassItem;
      };
      if (!res.ok) throw new Error(data.error || "Échec de la création de la classe.");
      toast({
        title: "Classe créée",
        description: `La classe « ${data.class?.name} » a été créée dans le département de ${data.class?.department}.`,
      });
      setShowCreate(false);
      await loadClasses();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setCreating(false);
    }
  };

  // ─── Edit class ──────────────────────────────────────────────────────────
  const openEditDialog = (c: TrainingClassItem) => {
    setEditTarget(c);
    setEditName(c.name);
    setEditCapacity(String(c.capacity));
  };

  const handleEditSave = async () => {
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/classes/${editTarget.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName, capacity: Number(editCapacity) }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Échec de la modification.");
      toast({ title: "Classe modifiée", description: "Les informations de la classe ont été mises à jour." });
      setEditTarget(null);
      await loadClasses();
      if (detail?.id === editTarget.id) {
        await refreshDetail(editTarget.id, editTarget.department);
      }
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  // ─── Delete class ────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/classes/${deleteTarget.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Échec de la suppression.");
      toast({
        title: "Classe supprimée",
        description: `La classe « ${deleteTarget.name} » a été supprimée. Ses candidats ne sont plus affectés.`,
      });
      if (detail?.id === deleteTarget.id) setDetail(null);
      setDeleteTarget(null);
      await loadClasses();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setDeleting(false);
    }
  };

  // ─── Assign / remove member ──────────────────────────────────────────────
  const handleAssign = async () => {
    if (!detail || !assignUserId) return;
    setAssigning(true);
    try {
      const res = await fetch(`/api/admin/classes/${detail.id}/members`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: assignUserId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; moved?: boolean };
      if (!res.ok) throw new Error(data.error || "Échec de l'affectation.");
      const chosen = eligible.find((c) => c.userId === assignUserId);
      toast({
        title: data.moved ? "Candidat déplacé" : "Candidat affecté",
        description: `${chosen ? fullNameOf(chosen) : "Le candidat"} a été affecté à la classe « ${detail.name} ».`,
      });
      setAssignUserId("");
      await refreshDetail(detail.id, detail.department);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setAssigning(false);
    }
  };

  const handleRemoveMember = async (member: ClassMemberItem) => {
    if (!detail) return;
    setRemovingUserId(member.userId);
    try {
      const res = await fetch(
        `/api/admin/classes/${detail.id}/members?userId=${encodeURIComponent(member.userId)}`,
        { method: "DELETE", credentials: "include" }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Échec du retrait.");
      toast({
        title: "Candidat retiré",
        description: `${fullNameOf(member)} a été retiré de la classe « ${detail.name} ».`,
      });
      await refreshDetail(detail.id, detail.department);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setRemovingUserId(null);
    }
  };

  // ─── Import CSV / Word ───────────────────────────────────────────────────
  const handleImportFile = async (file: File) => {
    if (!detail) return;
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/admin/classes/${detail.id}/import`, {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as
        | ImportReportResponse
        | { error?: string };
      if (!res.ok) {
        throw new Error(
          ("error" in data && data.error) || "Échec de l'import du fichier."
        );
      }
      setImportReport(data as ImportReportResponse);
      await refreshDetail(detail.id, detail.department);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Import impossible",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const downloadCsvTemplate = () => {
    // BOM pour que Excel ouvre directement en UTF-8
    const content =
      "\uFEFFPrenom;Nom;Telephone;Reference\n" +
      "Ibrahima;Demba;78 873 23 53;\n" +
      "Ousmane;Ndiaye;788732353;FS-2026-000849\n";
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modele-import-eleves-classe.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  // ─── Manual add / remove imported student ───────────────────────────────
  const handleAddStudent = async () => {
    if (!detail || !addFirstName.trim()) return;
    setAddingStudent(true);
    try {
      const res = await fetch(`/api/admin/classes/${detail.id}/students`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: addFirstName,
          lastName: addLastName,
          phone: addPhone,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Échec de l'ajout.");
      toast({
        title: "Élève ajouté",
        description: `${addFirstName.trim()} ${addLastName.trim()}`.trim() + ` a été ajouté à la classe « ${detail.name} ».`,
      });
      setAddFirstName("");
      setAddLastName("");
      setAddPhone("");
      setShowAddStudent(false);
      await refreshDetail(detail.id, detail.department);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setAddingStudent(false);
    }
  };

  const handleRemoveStudent = async (student: ClassStudentItem) => {
    if (!detail) return;
    setRemovingStudentId(student.id);
    try {
      const res = await fetch(
        `/api/admin/classes/${detail.id}/students?studentId=${encodeURIComponent(student.id)}`,
        { method: "DELETE", credentials: "include" }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Échec du retrait.");
      toast({
        title: "Élève retiré",
        description: `${fullNameOf(student)} a été retiré de la classe « ${detail.name} ».`,
      });
      await refreshDetail(detail.id, detail.department);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setRemovingStudentId(null);
    }
  };

  // ─── Derived data ────────────────────────────────────────────────────────
  const classesByDepartment = React.useMemo(() => {
    const map = new Map<string, { classCount: number; memberCount: number }>();
    for (const c of classes) {
      const entry = map.get(c.department) ?? { classCount: 0, memberCount: 0 };
      entry.classCount += 1;
      entry.memberCount += c.memberCount;
      map.set(c.department, entry);
    }
    return map;
  }, [classes]);

  const departmentClasses = React.useMemo(
    () =>
      selectedDepartment
        ? classes.filter((c) => c.department === selectedDepartment)
        : [],
    [classes, selectedDepartment]
  );

  const filteredRegions = React.useMemo(() => {
    const q = deptSearch.trim().toLowerCase();
    if (!q) return SENEGAL_REGIONS;
    return SENEGAL_REGIONS.map((r) => ({
      region: r.region,
      departments: r.departments.filter(
        (d) =>
          d.toLowerCase().includes(q) || r.region.toLowerCase().includes(q)
      ),
    })).filter((r) => r.departments.length > 0);
  }, [deptSearch]);

  const isClassFull = (c: TrainingClassItem) => c.memberCount >= c.capacity;
  const canAssignToDetail = detail !== null && detail.memberCount < detail.capacity;
  const detailClassFull = detail !== null && detail.memberCount >= detail.capacity;
  const eligibleWithoutClass = eligible.filter((c) => c.currentClass === null);

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Department selector card */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_auto] md:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="classes-department" className="text-xs font-medium text-muted-foreground">
                Département (centre de formation)
              </Label>
              <Select
                value={selectedDepartment ?? "all"}
                onValueChange={(v) => setSelectedDepartment(v === "all" ? null : v)}
              >
                <SelectTrigger id="classes-department" className="w-full md:w-72">
                  <SelectValue placeholder="Tous les départements" />
                </SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-2rem)]">
                  <SelectItem value="all">Tous les départements (vue d&apos;ensemble)</SelectItem>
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
              {selectedDepartment && (
                <Button variant="outline" onClick={() => setSelectedDepartment(null)}>
                  <ChevronLeft className="mr-1.5 h-4 w-4" />
                  Vue d&apos;ensemble
                </Button>
              )}
              <Button
                onClick={() => openCreateDialog(selectedDepartment ?? undefined)}
                className="bg-brand text-white hover:bg-brand/90"
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Créer une classe
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Loading / error states */}
      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Erreur</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : selectedDepartment === null ? (
        /* ─── Overview: all 46 departments grouped by region ─────────────── */
        <div className="space-y-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={deptSearch}
              onChange={(e) => setDeptSearch(e.target.value)}
              placeholder="Rechercher un département ou une région…"
              className="pl-9"
              aria-label="Rechercher un département"
            />
          </div>
          {filteredRegions.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
                <Inbox className="h-8 w-8 text-muted-foreground" />
                <p className="mt-3 text-sm text-muted-foreground">
                  Aucun département ne correspond à « {deptSearch} ».
                </p>
              </CardContent>
            </Card>
          ) : (
            filteredRegions.map((r) => (
              <section key={r.region} aria-label={`Région de ${r.region}`}>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-navy">
                  <MapPin className="h-4 w-4 text-brand" />
                  Région de {r.region}
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {r.departments.map((d) => {
                    const stats = classesByDepartment.get(d);
                    const hasClasses = (stats?.classCount ?? 0) > 0;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSelectedDepartment(d)}
                        aria-label={`Ouvrir les classes du département de ${d}`}
                        className={`group rounded-xl border p-4 text-left transition-all hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                          hasClasses
                            ? "border-brand-green/40 bg-brand-green/5 hover:border-brand-green"
                            : "border-border bg-card hover:border-brand/40"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-navy">{d}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              Département · centre de formation
                            </p>
                          </div>
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                              hasClasses ? "bg-brand-green/15 text-brand-green" : "bg-brand/10 text-brand"
                            }`}
                          >
                            <School className="h-4.5 w-4.5" />
                          </div>
                        </div>
                        <div className="mt-3 flex items-center gap-2 text-xs">
                          <Badge
                            className={
                              hasClasses
                                ? "bg-brand-green text-white border border-brand-green"
                                : "bg-muted text-muted-foreground border border-border"
                            }
                          >
                            {stats?.classCount ?? 0} classe{(stats?.classCount ?? 0) > 1 ? "s" : ""}
                          </Badge>
                          <span className="flex items-center gap-1 text-muted-foreground">
                            <Users className="h-3 w-3" />
                            {stats?.memberCount ?? 0} candidat{(stats?.memberCount ?? 0) > 1 ? "s" : ""}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      ) : (
        /* ─── Department view: its classes ───────────────────────────────── */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-navy">
              <School className="h-5 w-5 text-brand-green" />
              Département de {selectedDepartment}
            </h2>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Badge className="bg-brand-green text-white border border-brand-green">
                {departmentClasses.length} classe{departmentClasses.length > 1 ? "s" : ""}
              </Badge>
              <span className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {departmentClasses.reduce((acc, c) => acc + c.memberCount, 0)} candidat
                {departmentClasses.reduce((acc, c) => acc + c.memberCount, 0) > 1 ? "s" : ""}
              </span>
            </div>
          </div>

          {departmentClasses.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand/10 text-brand">
                  <School className="h-7 w-7" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-navy">
                  Aucune classe dans le département de {selectedDepartment}
                </h3>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">
                  Créez la première classe de ce département (ex. « Classe Médina », « Classe Dieuppeul ») pour y affecter les candidats dont le forfait est validé.
                </p>
                <Button className="mt-4 bg-brand text-white hover:bg-brand/90" onClick={() => openCreateDialog(selectedDepartment)}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Créer une classe
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {departmentClasses.map((c) => {
                const pct = Math.min(100, Math.round((c.memberCount / Math.max(1, c.capacity)) * 100));
                return (
                  <Card
                    key={c.id}
                    className="cursor-pointer transition-all hover:shadow-md hover:border-brand/40"
                    onClick={() => void openDetail(c)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-navy">{c.name}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Département de {c.department} · créée le {formatDateFr(c.createdAt)}
                          </p>
                        </div>
                        <Badge
                          className={
                            isClassFull(c)
                              ? "bg-italian-red text-white border border-italian-red shrink-0"
                              : "bg-brand-green text-white border border-brand-green shrink-0"
                          }
                        >
                          {c.memberCount} / {c.capacity}
                        </Badge>
                      </div>
                      <div className="mt-3 space-y-1.5">
                        <Progress value={pct} className="h-2" aria-label={`${c.memberCount} candidats sur ${c.capacity}`} />
                        <p className="text-xs text-muted-foreground">
                          {isClassFull(c)
                            ? "Classe complète"
                            : `${c.capacity - c.memberCount} place${c.capacity - c.memberCount > 1 ? "s" : ""} disponible${c.capacity - c.memberCount > 1 ? "s" : ""}`}
                        </p>
                      </div>
                      <div
                        className="mt-3 flex items-center justify-end gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void openDetail(c)}
                          title="Voir les candidats de la classe"
                        >
                          <Users className="h-3.5 w-3.5" />
                          Candidats
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditDialog(c)}
                          title="Modifier le nom ou la capacité"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setDeleteTarget(c)}
                          title="Supprimer la classe"
                          className="text-italian-red hover:bg-italian-red/5 hover:text-italian-red"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── Create class dialog ─────────────────────────────────────────── */}
      <Dialog open={showCreate} onOpenChange={(open) => !creating && setShowCreate(open)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-brand" />
              Créer une classe
            </DialogTitle>
            <DialogDescription>
              La classe est rattachée à un département (centre de formation). Capacité par défaut : 50 candidats.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="class-name">Nom de la classe</Label>
              <Input
                id="class-name"
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                placeholder="Ex. Classe Médina, Classe Dieuppeul…"
                maxLength={80}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="class-department">Département</Label>
              <Select value={createDepartment} onValueChange={setCreateDepartment}>
                <SelectTrigger id="class-department" className="w-full">
                  <SelectValue placeholder="Choisir un département" />
                </SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-2rem)] max-h-72">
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
            <div className="space-y-1.5">
              <Label htmlFor="class-capacity">Capacité (nombre max de candidats)</Label>
              <Input
                id="class-capacity"
                type="number"
                min={1}
                max={500}
                value={createCapacity}
                onChange={(e) => setCreateCapacity(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" disabled={creating} onClick={() => setShowCreate(false)}>
              Annuler
            </Button>
            <Button
              onClick={() => void handleCreate()}
              disabled={creating || !createName.trim() || !createDepartment}
              className="bg-brand text-white hover:bg-brand/90"
            >
              {creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
              Créer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Class detail dialog (candidates of the class) ───────────────── */}
      <Dialog open={detail !== null} onOpenChange={(open) => !open && setDetail(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto custom-scrollbar sm:max-w-3xl">
          {detail === null || loadingDetail ? (
            <div className="space-y-3 py-4">
              <Skeleton className="h-8 w-1/2" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2 text-lg">
                  <School className="h-5 w-5 text-brand-green" />
                  {detail.name}
                  <Badge className="bg-brand-green text-white border border-brand-green">
                    {detail.department}
                  </Badge>
                  <Badge variant="outline" className="border-border text-navy">
                    {detail.memberCount} / {detail.capacity} occupants
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  Candidats plateforme affectés et élèves importés (CSV / Word) de cette classe. Une classe accueille au maximum {detail.capacity} occupants.
                </DialogDescription>
              </DialogHeader>

              {/* Assign a candidate */}
              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-navy">
                  <UserPlus className="h-4 w-4 text-brand" />
                  Affecter un candidat à cette classe
                </p>
                {detail.memberCount >= detail.capacity ? (
                  <Alert className="border-italian-red/40 bg-italian-red/5">
                    <AlertCircle className="h-4 w-4 text-italian-red" />
                    <AlertTitle className="text-sm">Classe complète ({detail.memberCount}/{detail.capacity})</AlertTitle>
                    <AlertDescription className="text-xs">
                      Augmentez la capacité ou créez une nouvelle classe dans le département de {detail.department} pour accueillir d&apos;autres candidats.
                    </AlertDescription>
                  </Alert>
                ) : eligible.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Aucun candidat éligible dans le département de {detail.department} : seuls les candidats dont le forfait est payé et validé, rattachés à ce département, peuvent être affectés.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Select value={assignUserId} onValueChange={setAssignUserId}>
                      <SelectTrigger className="w-full sm:flex-1" aria-label="Choisir un candidat à affecter">
                        <SelectValue placeholder="Choisir un candidat éligible…" />
                      </SelectTrigger>
                      <SelectContent className="max-w-[calc(100vw-4rem)] max-h-72">
                        {eligibleWithoutClass.length > 0 && (
                          <SelectGroup>
                            <SelectLabel>Non affectés ({eligibleWithoutClass.length})</SelectLabel>
                            {eligibleWithoutClass.map((c) => (
                              <SelectItem key={c.userId} value={c.userId}>
                                {fullNameOf(c)} — {c.email}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        )}
                        {eligible
                          .filter((c) => c.currentClass !== null)
                          .map((c) => (
                            <SelectItem key={c.userId} value={c.userId}>
                              {fullNameOf(c)} — actuellement : {c.currentClass?.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <Button
                      onClick={() => void handleAssign()}
                      disabled={!assignUserId || assigning}
                      className="bg-brand text-white hover:bg-brand/90"
                    >
                      {assigning ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <UserPlus className="mr-2 h-4 w-4" />
                      )}
                      Affecter
                    </Button>
                  </div>
                )}
              </div>

              {/* Members list */}
              {detailMembers.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center">
                  <Inbox className="h-7 w-7 text-muted-foreground" />
                  <p className="mt-2 text-sm text-muted-foreground">
                    Aucun candidat dans cette classe pour le moment.
                  </p>
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto custom-scrollbar rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Candidat</TableHead>
                        <TableHead className="hidden sm:table-cell">Téléphone</TableHead>
                        <TableHead>Paiement</TableHead>
                        <TableHead className="hidden md:table-cell">Affecté le</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detailMembers.map((m) => (
                        <TableRow key={m.userId}>
                          <TableCell>
                            <p className="font-medium text-navy">{fullNameOf(m)}</p>
                            <p className="text-xs text-muted-foreground">{m.email}</p>
                          </TableCell>
                          <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">
                            {m.phone ?? "—"}
                          </TableCell>
                          <TableCell>
                            {m.paymentStatus === "Paid" ? (
                              <Badge className="bg-brand-green text-white border border-brand-green">
                                <GraduationCap className="mr-1 h-3 w-3" />
                                Validé
                              </Badge>
                            ) : (
                              <Badge className="bg-amber-100 text-amber-800 border border-amber-300">
                                En attente
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                            {formatDateFr(m.assignedAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={removingUserId === m.userId}
                              onClick={() => void handleRemoveMember(m)}
                              title="Retirer ce candidat de la classe"
                              className="text-italian-red hover:bg-italian-red/5 hover:text-italian-red"
                            >
                              {removingUserId === m.userId ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <UserMinus className="h-3.5 w-3.5" />
                              )}
                              Retirer
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {/* ─── Élèves importés (CSV / Word / saisie manuelle) ─────────────── */}
              <div className="rounded-lg border bg-muted/30 p-3 space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.docx,.txt"
                  className="hidden"
                  aria-hidden="true"
                  tabIndex={-1}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImportFile(f);
                    else e.target.value = "";
                  }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-navy">
                    <Upload className="h-4 w-4 text-brand" />
                    Élèves importés ({detailStudents.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={importing || detailClassFull}
                      className="bg-brand text-white hover:bg-brand/90"
                      title="Importer une liste d'élèves depuis un fichier CSV ou Word (.docx)"
                    >
                      {importing ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Importer CSV / Word
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={downloadCsvTemplate}
                      title="Télécharger un modèle CSV à remplir"
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Modèle
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowAddStudent((v) => !v)}
                      disabled={detailClassFull}
                      title="Ajouter un élève manuellement"
                    >
                      <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                      Ajouter
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Formats acceptés : CSV (Prénom ; Nom ; Téléphone) et Word (.docx) avec tableau — prénom, nom et
                  numéro de téléphone détectés automatiquement. Capacité de la classe respectée.
                </p>

                {showAddStudent && (
                  <div className="grid grid-cols-1 gap-2 rounded-lg border bg-card p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                    <Input
                      placeholder="Prénom *"
                      value={addFirstName}
                      onChange={(e) => setAddFirstName(e.target.value)}
                      aria-label="Prénom de l'élève"
                      maxLength={80}
                    />
                    <Input
                      placeholder="Nom"
                      value={addLastName}
                      onChange={(e) => setAddLastName(e.target.value)}
                      aria-label="Nom de l'élève"
                      maxLength={80}
                    />
                    <Input
                      placeholder="Téléphone (ex. 77 123 45 67)"
                      value={addPhone}
                      onChange={(e) => setAddPhone(e.target.value)}
                      aria-label="Téléphone de l'élève"
                    />
                    <Button
                      onClick={() => void handleAddStudent()}
                      disabled={addingStudent || !addFirstName.trim()}
                      className="bg-brand text-white hover:bg-brand/90"
                    >
                      {addingStudent ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Ajouter
                    </Button>
                  </div>
                )}

                {detailStudents.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-4 py-4 text-center text-sm text-muted-foreground">
                    Aucun élève importé. Cliquez sur « Importer CSV / Word » pour charger une liste (ex. « coorizon
                    liste classe 1.docx »).
                  </p>
                ) : (
                  <div className="max-h-72 overflow-y-auto custom-scrollbar rounded-lg border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Élève</TableHead>
                          <TableHead className="hidden sm:table-cell">Téléphone</TableHead>
                          <TableHead className="hidden md:table-cell">Référence</TableHead>
                          <TableHead>Source</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {detailStudents.map((s) => {
                          const badge = studentSourceBadge(s.source);
                          return (
                            <TableRow key={s.id}>
                              <TableCell>
                                <p className="font-medium text-navy">{fullNameOf(s)}</p>
                              </TableCell>
                              <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">
                                {s.phone ?? "—"}
                              </TableCell>
                              <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                                {s.reference ?? "—"}
                              </TableCell>
                              <TableCell>
                                <Badge className={badge.className}>{badge.label}</Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={removingStudentId === s.id}
                                  onClick={() => void handleRemoveStudent(s)}
                                  title="Retirer cet élève de la classe"
                                  className="text-italian-red hover:bg-italian-red/5 hover:text-italian-red"
                                >
                                  {removingStudentId === s.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <UserMinus className="h-3.5 w-3.5" />
                                  )}
                                  Retirer
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ─── Import report dialog ──────────────────────────────────────── */}
      <Dialog
        open={importReport !== null}
        onOpenChange={(open) => !open && setImportReport(null)}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto custom-scrollbar sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-brand-green" />
              Rapport d&apos;import
            </DialogTitle>
            <DialogDescription>
              {importReport
                ? `Fichier « ${importReport.fileName} » — classe « ${detail?.name ?? ""} »`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {importReport && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-lg border bg-card px-3 py-2 text-center">
                  <p className="text-lg font-semibold text-navy">{importReport.totalRows}</p>
                  <p className="text-xs text-muted-foreground">Lignes lues</p>
                </div>
                <div className="rounded-lg border border-brand-green/40 bg-brand-green/5 px-3 py-2 text-center">
                  <p className="text-lg font-semibold text-brand-green">{importReport.importedCount}</p>
                  <p className="text-xs text-muted-foreground">Importés</p>
                </div>
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-center">
                  <p className="text-lg font-semibold text-amber-700">{importReport.duplicatesCount}</p>
                  <p className="text-xs text-muted-foreground">Doublons ignorés</p>
                </div>
                <div className="rounded-lg border border-italian-red/40 bg-italian-red/5 px-3 py-2 text-center">
                  <p className="text-lg font-semibold text-italian-red">{importReport.invalidCount}</p>
                  <p className="text-xs text-muted-foreground">Lignes invalides</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                La classe compte désormais {importReport.occupancy} / {importReport.capacity} occupants.
              </p>

              {importReport.importedCount > 0 && (
                <div>
                  <p className="mb-1.5 text-sm font-medium text-navy">Élèves importés</p>
                  <div className="max-h-40 overflow-y-auto custom-scrollbar rounded-lg border px-3 py-2 text-sm">
                    {importReport.imported.map((s) => (
                      <p key={s.id} className="py-0.5">
                        {fullNameOf(s)}
                        {s.phone ? ` — ${s.phone}` : ""}
                        {s.reference ? ` (${s.reference})` : ""}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {importReport.duplicatesCount > 0 && (
                <div>
                  <p className="mb-1.5 text-sm font-medium text-navy">Doublons ignorés</p>
                  <div className="max-h-40 overflow-y-auto custom-scrollbar rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-sm">
                    {importReport.duplicates.map((d, i) => (
                      <p key={i} className="py-0.5">
                        <span className="font-medium">
                          {fullNameOf(d.student)}
                          {d.student.phone ? ` (${d.student.phone})` : ""}
                        </span>
                        <span className="text-muted-foreground"> — {d.reason}</span>
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {importReport.invalidCount > 0 && (
                <div>
                  <p className="mb-1.5 text-sm font-medium text-navy">Lignes invalides</p>
                  <div className="max-h-40 overflow-y-auto custom-scrollbar rounded-lg border border-italian-red/30 bg-italian-red/5 px-3 py-2 text-sm">
                    {importReport.invalid.map((row, i) => (
                      <p key={i} className="py-0.5">
                        <span className="text-muted-foreground">Ligne {row.line} — « {row.preview} » :</span>{" "}
                        {row.reason}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setImportReport(null)}>Fermer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Edit class dialog ───────────────────────────────────────────── */}
      <Dialog open={editTarget !== null} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-5 w-5 text-brand" />
              Modifier la classe
            </DialogTitle>
            <DialogDescription>
              {editTarget ? `Classe « ${editTarget.name} » — département de ${editTarget.department}.` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-class-name">Nom de la classe</Label>
              <Input
                id="edit-class-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={80}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-class-capacity">Capacité</Label>
              <Input
                id="edit-class-capacity"
                type="number"
                min={1}
                max={500}
                value={editCapacity}
                onChange={(e) => setEditCapacity(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                La capacité ne peut pas être inférieure au nombre de candidats déjà affectés.
              </p>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" disabled={savingEdit} onClick={() => setEditTarget(null)}>
              Annuler
            </Button>
            <Button onClick={() => void handleEditSave()} disabled={savingEdit || !editName.trim()}>
              {savingEdit ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Delete class confirmation ───────────────────────────────────── */}
      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer la classe « {deleteTarget?.name} » ?</AlertDialogTitle>
            <AlertDialogDescription>
              Les {deleteTarget?.memberCount ?? 0} candidat(s) affecté(s) ne seront pas supprimés : ils resteront dans
              l&apos;onglet Candidatures et pourront être affectés à une autre classe du département de{" "}
              {deleteTarget?.department}. Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
              disabled={deleting}
              className="bg-italian-red text-white hover:bg-italian-red/90"
            >
              {deleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// ClassAssignDialog — quick assign/unassign of ONE candidature (row action).
// Shown when the admin clicks "Classe" on a formation candidature.
// ═══════════════════════════════════════════════════════════════════════════

interface ClassAssignDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  candidateUserId: string;
  candidateName: string;
  candidateDepartment: string | null;
  currentClass: { id: string; name: string; department: string } | null;
  paymentValidated: boolean;
  onAssigned?: () => void;
}

export function ClassAssignDialog({
  open,
  onOpenChange,
  candidateUserId,
  candidateName,
  candidateDepartment,
  currentClass,
  paymentValidated,
  onAssigned,
}: ClassAssignDialogProps) {
  const { toast } = useToast();
  const [classes, setClasses] = React.useState<TrainingClassItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [selectedClassId, setSelectedClassId] = React.useState<string>("");
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setSelectedClassId(currentClass?.id ?? "");
    setLoading(true);
    setClasses([]);
    const url = candidateDepartment
      ? `/api/admin/classes?department=${encodeURIComponent(candidateDepartment)}`
      : "/api/admin/classes";
    fetch(url, { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Échec du chargement des classes.");
        const data = (await res.json()) as ClassesResponse;
        setClasses(data.classes);
      })
      .catch(() => {
        setClasses([]);
      })
      .finally(() => setLoading(false));
  }, [open, candidateUserId]);

  const handleUnassign = async () => {
    if (!currentClass) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/admin/classes/${currentClass.id}/members?userId=${encodeURIComponent(candidateUserId)}`,
        { method: "DELETE", credentials: "include" }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Échec du retrait.");
      toast({
        title: "Candidat retiré",
        description: `${candidateName} a été retiré de la classe « ${currentClass.name} ».`,
      });
      onOpenChange(false);
      onAssigned?.();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssign = async () => {
    if (!selectedClassId) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/classes/${selectedClassId}/members`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: candidateUserId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; moved?: boolean };
      if (!res.ok) throw new Error(data.error || "Échec de l'affectation.");
      const chosen = classes.find((c) => c.id === selectedClassId);
      toast({
        title: data.moved ? "Candidat déplacé" : "Candidat affecté",
        description: `${candidateName} a été affecté à la classe « ${chosen?.name ?? ""} » (centre de ${chosen?.department ?? ""}).`,
      });
      onOpenChange(false);
      onAssigned?.();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !submitting && onOpenChange(o)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <School className="h-5 w-5 text-brand-green" />
            Affectation à une classe
          </DialogTitle>
          <DialogDescription>
            {candidateName}
            {candidateDepartment ? ` — centre de ${candidateDepartment}` : " — aucun centre renseigné"}
          </DialogDescription>
        </DialogHeader>

        {!paymentValidated ? (
          <Alert className="border-amber-300 bg-amber-50">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <AlertTitle className="text-sm">Paiement non validé</AlertTitle>
            <AlertDescription className="text-xs">
              Le candidat peut être affecté à une classe une fois son paiement du Forfait Formation validé par
              l&apos;administration (validez-le depuis l&apos;onglet Forfait ou Paiements).
            </AlertDescription>
          </Alert>
        ) : loading ? (
          <div className="space-y-2 py-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : classes.length === 0 ? (
          <Alert className="border-amber-300 bg-amber-50">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <AlertTitle className="text-sm">
              {candidateDepartment ? `Aucune classe dans le département de ${candidateDepartment}` : "Aucune classe créée"}
            </AlertTitle>
            <AlertDescription className="text-xs">
              Créez d&apos;abord une classe dans ce département depuis la vue « Classes par département » de l&apos;onglet
              Candidatures.
            </AlertDescription>
          </Alert>
        ) : (
          <div className="space-y-4">
            {currentClass && (
              <p className="rounded-lg border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
                Actuellement : <span className="font-medium text-navy">{currentClass.name}</span> (centre de{" "}
                {currentClass.department})
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="assign-class-select">Classe ({candidateDepartment ?? "tous départements"})</Label>
              <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                <SelectTrigger id="assign-class-select" className="w-full">
                  <SelectValue placeholder="Choisir une classe…" />
                </SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-2rem)] max-h-72">
                  <SelectItem value="none">— Aucune classe (retirer l&apos;affectation) —</SelectItem>
                  {classes.map((c) => (
                    <SelectItem
                      key={c.id}
                      value={c.id}
                      disabled={c.memberCount >= c.capacity && c.id !== currentClass?.id}
                    >
                      {c.name} ({c.memberCount}/{c.capacity}
                      {c.memberCount >= c.capacity ? " — complète" : ""})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" disabled={submitting} onClick={() => onOpenChange(false)}>
            Fermer
          </Button>
          {paymentValidated && classes.length > 0 && (
            selectedClassId === "none" ? (
              currentClass && (
                <Button
                  variant="outline"
                  onClick={() => void handleUnassign()}
                  disabled={submitting}
                  className="text-italian-red hover:bg-italian-red/5 hover:text-italian-red"
                >
                  {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserMinus className="mr-2 h-4 w-4" />}
                  Retirer de la classe
                </Button>
              )
            ) : (
              selectedClassId && selectedClassId !== currentClass?.id && (
                <Button
                  onClick={() => void handleAssign()}
                  disabled={submitting}
                  className="bg-brand text-white hover:bg-brand/90"
                >
                  {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
                  Affecter à la classe
                </Button>
              )
            )
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
