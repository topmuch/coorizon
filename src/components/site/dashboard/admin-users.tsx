"use client";

import * as React from "react";
import {
  Users,
  Search,
  MoreVertical,
  UserCheck,
  UserX,
  Shield,
  Eye,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Mail,
  Phone,
  Calendar,
  Building2,
  GraduationCap,
  Briefcase,
  FileText,
  Send,
  Plane,
  CreditCard,
  MessageSquare,
  Bell,
  Award,
  ClipboardList,
  RefreshCw,
  AlertCircle,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  Plus,
  Trash2,
  Globe,
  Home,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { AdminSectionAlerts } from "../dashboard/admin-section-alerts";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { useToast } from "@/hooks/use-toast";
import { useSession } from "@/lib/auth/session-provider";
import { ROLE_LABELS, ROLES, ALL_ROLES } from "@/lib/permissions";
import {
  SENEGAL_REGIONS,
  ITALIAN_REGIONS,
  PROFESSION_GROUPS,
  EDUCATION_LEVEL_OPTIONS,
} from "@/lib/senegal-data";
import type { Role } from "@/lib/permissions";
import { CreateCaseDialog } from "./admin-immigration";

// ─── Types ─────────────────────────────────────────────────────────────────

type UserStatus = "Active" | "Pending" | "Suspended" | "Deactivated";

interface UserListItem {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  candidateProfile: { id: string; department: string | null } | null;
  recruiterProfile: {
    id: string;
    company: { legalName: string } | null;
  } | null;
}

interface UsersListResponse {
  users: UserListItem[];
  total: number;
  page: number;
  pageSize: number;
}

interface UserDetail {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  isActive: boolean;
  emailVerified: string | null;
  preferredLang: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
  candidateProfile: {
    id: string;
    nationality: string | null;
    residenceCountry: string | null;
    city: string | null;
    dateOfBirth: string | null;
    desiredJob: string | null;
    sector: string | null;
    profession: string | null;
    department: string | null;
    preferredItalianRegion: string | null;
    educationLevel: string | null;
    italianLevel: string | null;
    languages: string | null;
    availability: string | null;
    completionPct: number;
  } | null;
  recruiterProfile: {
    id: string;
    jobTitle: string | null;
    responsibleName: string | null;
    company: {
      id: string;
      legalName: string;
      status: string;
      city: string | null;
      sector: string | null;
    } | null;
  } | null;
  trainerProfile: {
    id: string;
    bio: string | null;
    specialties: string | null;
    isActive: boolean;
  } | null;
  _count: Record<string, number>;
}

interface AuditTrailEntry {
  id: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  ipAddress: string | null;
  createdAt: string;
  actor: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    email: string;
  } | null;
}

interface UserDetailResponse {
  user: UserDetail;
  counts: Record<string, number>;
  auditTrail: AuditTrailEntry[];
}

// ─── Create user form ──────────────────────────────────────────────────────

interface CreateUserForm {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  role: string;
}

const EMPTY_CREATE_FORM: CreateUserForm = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  password: "",
  role: "",
};

// ─── Edit user form ────────────────────────────────────────────────────────

interface EditUserForm {
  // ── Compte ──
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  /** Leave empty to keep the current password. */
  password: string;
  status: UserStatus;
  role: Role;
  /** Interface language: "fr" | "it". */
  preferredLang: string;
  // ── Cursus candidat ──
  dateOfBirth: string; // YYYY-MM-DD
  nationality: string;
  residenceCountry: string;
  city: string;
  profession: string;
  educationLevel: string;
  /** Centre de formation (département du Sénégal). */
  department: string;
  preferredItalianRegion: string;
  /** Free text, e.g. "Wolof, Français". */
  languages: string;
  /** "Aucun" | "A1".."C2". */
  italianLevel: string;
}

const EMPTY_EDIT_FORM: EditUserForm = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  password: "",
  status: "Active",
  role: ROLES.Candidate,
  preferredLang: "fr",
  dateOfBirth: "",
  nationality: "",
  residenceCountry: "",
  city: "",
  profession: "",
  educationLevel: "",
  department: "",
  preferredItalianRegion: "",
  languages: "",
  italianLevel: "Aucun",
};

/** Sentinel value used by Select items for "not filled in". */
const NONE_VALUE = "__none__";

const COUNTRIES = [
  "Sénégal",
  "Côte d'Ivoire",
  "Mali",
  "Guinée",
  "Burkina Faso",
  "Bénin",
  "Togo",
  "Cameroun",
  "Autre",
];

const ITALIAN_LEVELS_LIST = ["Aucun", "A1", "A2", "B1", "B2", "C1", "C2"];

const EDIT_STATUS_OPTIONS: UserStatus[] = [
  "Active",
  "Pending",
  "Suspended",
  "Deactivated",
];

// ─── Display metadata ──────────────────────────────────────────────────────

const STATUS_LABELS: Record<UserStatus, string> = {
  Active: "Actif",
  Pending: "En attente",
  Suspended: "Suspendu",
  Deactivated: "Désactivé",
};

const COMPANY_STATUS_LABELS: Record<string, string> = {
  Pending: "En attente de validation",
  Validated: "Validée",
  Suspended: "Suspendue",
  Rejected: "Rejetée",
};

function statusBadgeClass(status: UserStatus): string {
  switch (status) {
    case "Active":
      return "bg-brand-green/10 text-brand-green border border-brand-green/30";
    case "Pending":
      return "bg-amber-50 text-amber-800 border border-amber-200";
    case "Suspended":
      return "bg-italian-red/10 text-italian-red border border-italian-red/30";
    case "Deactivated":
      return "bg-muted text-muted-foreground border border-border";
    default:
      return "bg-muted text-muted-foreground border border-border";
  }
}

function roleBadgeClass(role: Role): string {
  switch (role) {
    case "Candidate":
      return "bg-blue-50 text-blue-700 border border-blue-200";
    case "Recruiter":
      return "bg-brand-green/10 text-brand-green border border-brand-green/30";
    case "Trainer":
      return "bg-purple-50 text-purple-700 border border-purple-200";
    case "RecruitmentAgent":
    case "ImmigrationAgent":
      return "bg-navy/10 text-navy border border-navy/30";
    case "Admin":
      return "bg-italian-red/10 text-italian-red border border-italian-red/30";
    case "SuperAdmin":
      return "bg-navy text-white border border-navy font-semibold";
    default:
      return "bg-muted text-muted-foreground border border-border";
  }
}

function roleIcon(role: Role): React.ComponentType<{ className?: string }> | null {
  switch (role) {
    case "Candidate":
      return Users;
    case "Recruiter":
      return Building2;
    case "Trainer":
      return GraduationCap;
    case "RecruitmentAgent":
    case "ImmigrationAgent":
      return Plane;
    case "Admin":
    case "SuperAdmin":
      return Shield;
    default:
      return null;
  }
}

// ─── Date helpers ──────────────────────────────────────────────────────────

function formatDateFr(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatDateTimeFr(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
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

function fullName(user: { firstName: string | null; lastName: string | null; email: string }): string {
  const name = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
  return name.length > 0 ? name : user.email;
}

function initials(user: { firstName: string | null; lastName: string | null; email: string }): string {
  const fi = user.firstName?.[0] ?? "";
  const li = user.lastName?.[0] ?? "";
  if (fi || li) return (fi + li).toUpperCase();
  return user.email[0]?.toUpperCase() ?? "?";
}

// ─── Sub-components ────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: UserStatus }) {
  return (
    <Badge variant="outline" className={cn("font-medium", statusBadgeClass(status))}>
      <span
        className={cn(
          "mr-1 inline-block size-1.5 rounded-full",
          status === "Active"
            ? "bg-brand-green"
            : status === "Pending"
            ? "bg-amber-500"
            : status === "Suspended"
            ? "bg-italian-red"
            : "bg-muted-foreground"
        )}
      />
      {STATUS_LABELS[status]}
    </Badge>
  );
}

function RoleBadge({ role }: { role: Role }) {
  const icon = roleIcon(role);
  return (
    <Badge variant="outline" className={cn("font-medium", roleBadgeClass(role))}>
      {icon ? React.createElement(icon, { className: "size-3" }) : null}
      {ROLE_LABELS[role]}
    </Badge>
  );
}

function AvatarInitials({ user }: { user: { firstName: string | null; lastName: string | null; email: string } }) {
  return (
    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-navy/10 text-xs font-semibold text-navy">
      {initials(user)}
    </div>
  );
}

// ─── Stat tile (used in detail dialog) ─────────────────────────────────────

interface StatTileProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | string;
  hint?: string;
}

function StatTile({ icon: Icon, label, value, hint }: StatTileProps) {
  return (
    <div className="rounded-lg border border-border bg-surface p-3">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="size-4" />
        <span className="text-xs font-medium">{label}</span>
      </div>
      <div className="mt-1 text-xl font-semibold text-ink">{value}</div>
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────

const PAGE_SIZE = 10;

export function AdminUsers() {
  const { toast } = useToast();
  const { user: sessionUser } = useSession();
  const isSuperAdmin = sessionUser?.role === ROLES.SuperAdmin;

  // List state
  const [users, setUsers] = React.useState<UserListItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);

  // Roles whose platform-wide login is disabled (Paramètres). Users of these
  // roles display a "Connexions désactivées" badge so deactivated profiles
  // are clearly visible in this list.
  const [disabledRoles, setDisabledRoles] = React.useState<string[]>([]);

  // Filters
  const [roleFilter, setRoleFilter] = React.useState<string>("all");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [centreFilter, setCentreFilter] = React.useState<string>("all");
  const [searchInput, setSearchInput] = React.useState("");
  const [appliedSearch, setAppliedSearch] = React.useState("");

  // Action state
  const [pendingId, setPendingId] = React.useState<string | null>(null);

  // Add user dialog (creation form)
  const [showAddDialog, setShowAddDialog] = React.useState(false);
  const [createForm, setCreateForm] = React.useState<CreateUserForm>(EMPTY_CREATE_FORM);
  const [creating, setCreating] = React.useState(false);

  // Detail dialog
  const [detailUserId, setDetailUserId] = React.useState<string | null>(null);
  const [detailNonce, setDetailNonce] = React.useState(0);
  const [detail, setDetail] = React.useState<UserDetail | null>(null);
  const [detailCounts, setDetailCounts] = React.useState<Record<string, number> | null>(null);
  const [detailAuditTrail, setDetailAuditTrail] = React.useState<AuditTrailEntry[]>([]);
  const [detailLoading, setDetailLoading] = React.useState(false);

  // Suspend confirmation
  const [suspendUserId, setSuspendUserId] = React.useState<string | null>(null);
  const suspendTarget = React.useMemo(
    () => users.find((u) => u.id === suspendUserId) ?? null,
    [users, suspendUserId]
  );

  // Delete confirmation
  const [deleteUserId, setDeleteUserId] = React.useState<string | null>(null);

  // Change role dialog
  const [changeRoleUserId, setChangeRoleUserId] = React.useState<string | null>(null);
  const [selectedRole, setSelectedRole] = React.useState<string>("");
  const changeRoleTarget = React.useMemo(
    () => users.find((u) => u.id === changeRoleUserId) ?? null,
    [users, changeRoleUserId]
  );

  // Edit user dialog (modifier un utilisateur — compte + cursus complet)
  const [editUserId, setEditUserId] = React.useState<string | null>(null);
  const [editForm, setEditForm] = React.useState<EditUserForm>(EMPTY_EDIT_FORM);
  const [savingEdit, setSavingEdit] = React.useState(false);
  const [editProfileLoading, setEditProfileLoading] = React.useState(false);
  const editTarget = React.useMemo(
    () => users.find((u) => u.id === editUserId) ?? null,
    [users, editUserId]
  );

  const openEdit = (user: UserListItem) => {
    setEditForm({
      ...EMPTY_EDIT_FORM,
      firstName: user.firstName ?? "",
      lastName: user.lastName ?? "",
      email: user.email ?? "",
      phone: user.phone ?? "",
      status: user.status,
      role: user.role,
    });
    setEditUserId(user.id);

    // Prefill the candidate cursus from the full detail endpoint.
    if (user.role === ROLES.Candidate) {
      setEditProfileLoading(true);
      void (async () => {
        try {
          const res = await fetch(`/api/admin/users/${user.id}`, {
            credentials: "include",
          });
          if (!res.ok) return;
          const data = (await res.json()) as UserDetailResponse;
          const cp = data.user.candidateProfile;
          setEditForm((f) => ({
            ...f,
            preferredLang: data.user.preferredLang || "fr",
            dateOfBirth: cp?.dateOfBirth ? cp.dateOfBirth.slice(0, 10) : "",
            nationality: cp?.nationality ?? "",
            residenceCountry: cp?.residenceCountry ?? "",
            city: cp?.city ?? "",
            profession: cp?.profession ?? "",
            educationLevel: cp?.educationLevel ?? "",
            department: cp?.department ?? "",
            preferredItalianRegion: cp?.preferredItalianRegion ?? "",
            languages: cp?.languages ?? "",
            italianLevel: cp?.italianLevel ?? "Aucun",
          }));
        } catch {
          // Prefill is best-effort; basic fields remain editable.
        } finally {
          setEditProfileLoading(false);
        }
      })();
    }
  };

  const closeEdit = () => {
    setEditUserId(null);
    setEditForm(EMPTY_EDIT_FORM);
    setEditProfileLoading(false);
  };

  const handleEditUser = async () => {
    if (!editUserId) return;
    const firstName = editForm.firstName.trim();
    const lastName = editForm.lastName.trim();
    const email = editForm.email.trim().toLowerCase();
    const phone = editForm.phone.trim();

    if (!firstName || !lastName || !email) {
      toast({
        variant: "destructive",
        title: "Champs requis",
        description: "Le prénom, le nom et l'email sont obligatoires.",
      });
      return;
    }
    if (editForm.password && editForm.password.length < 8) {
      toast({
        variant: "destructive",
        title: "Mot de passe trop court",
        description: "Le nouveau mot de passe doit contenir au moins 8 caractères.",
      });
      return;
    }

    setSavingEdit(true);
    try {
      const payload: Record<string, unknown> = {
        firstName,
        lastName,
        email,
        phone,
        status: editForm.status,
        preferredLang: editForm.preferredLang,
      };
      if (isSuperAdmin && editTarget && editForm.role !== editTarget.role) {
        payload.role = editForm.role;
      }
      if (editForm.password) payload.password = editForm.password;

      // Cursus candidat — sent only for Candidate accounts.
      if (editForm.role === ROLES.Candidate) {
        payload.dateOfBirth = editForm.dateOfBirth || null;
        payload.nationality = editForm.nationality || null;
        payload.residenceCountry = editForm.residenceCountry || null;
        payload.city = editForm.city || null;
        payload.profession = editForm.profession || null;
        payload.educationLevel = editForm.educationLevel || null;
        payload.department = editForm.department || null;
        payload.preferredItalianRegion = editForm.preferredItalianRegion || null;
        payload.languages = editForm.languages || null;
        payload.italianLevel =
          editForm.italianLevel === "Aucun" ? null : editForm.italianLevel;
      }

      const res = await fetch(`/api/admin/users/${editUserId}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Échec de la modification de l'utilisateur.");
      }
      toast({
        title: "Utilisateur modifié",
        description: `Les informations de ${firstName} ${lastName} ont été mises à jour.`,
      });
      // Refresh the detail dialog if it is open for the same user.
      setDetailNonce((n) => n + 1);
      closeEdit();
      await fetchUsers();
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

  // Create the administrative dossier (immigration) of a candidate, directly
  // from the Users tab actions menu. The candidate is notified in-app by the
  // API as soon as the dossier is created.
  const [dossierCandidate, setDossierCandidate] = React.useState<UserListItem | null>(null);

  // ─── Fetch list ───────────────────────────────────────────────────────
  const fetchUsers = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (roleFilter !== "all") qs.set("role", roleFilter);
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (centreFilter !== "all") qs.set("department", centreFilter);
      if (appliedSearch.trim()) qs.set("q", appliedSearch.trim());
      qs.set("page", String(page));
      qs.set("pageSize", String(PAGE_SIZE));
      const res = await fetch(`/api/admin/users?${qs.toString()}`, {
        credentials: "include",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Échec du chargement des utilisateurs.");
      }
      const data = (await res.json()) as UsersListResponse;
      setUsers(data.users);
      setTotal(data.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }, [roleFilter, statusFilter, centreFilter, appliedSearch, page]);
  React.useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);
  // Fetch the platform-wide disabled profiles (Paramètres) to badge the
  // affected accounts.
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/settings/roles", { credentials: "include" });
        if (!res.ok) return;
        const data = (await res.json()) as { roles?: { role: string; enabled: boolean }[] };
        if (!cancelled) {
          setDisabledRoles((data.roles ?? []).filter((r) => !r.enabled).map((r) => r.role));
        }
      } catch {
        // Badge is best-effort.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Reset to page 1 when filters change.
  React.useEffect(() => {
    setPage(1);
  }, [roleFilter, statusFilter, centreFilter, appliedSearch]);

  // ─── Fetch detail ─────────────────────────────────────────────────────
  React.useEffect(() => {
    if (!detailUserId) {
      setDetail(null);
      setDetailCounts(null);
      setDetailAuditTrail([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setDetailLoading(true);
      setDetail(null);
      setDetailCounts(null);
      setDetailAuditTrail([]);
      try {
        const res = await fetch(`/api/admin/users/${detailUserId}`, {
          credentials: "include",
        });
        if (cancelled) return;
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || "Utilisateur introuvable.");
        }
        const data = (await res.json()) as UserDetailResponse;
        if (!cancelled) {
          setDetail(data.user);
          setDetailCounts(data.counts);
          setDetailAuditTrail(data.auditTrail);
        }
      } catch (e) {
        if (!cancelled) {
          toast({
            variant: "destructive",
            title: "Erreur",
            description: e instanceof Error ? e.message : "Une erreur est survenue.",
          });
        }
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [detailUserId, detailNonce, toast]);

  // ─── Actions ──────────────────────────────────────────────────────────

  const runUpdate = async (
    userId: string,
    payload: { status?: UserStatus; role?: Role },
    successTitle: string,
    successDesc: string
  ): Promise<boolean> => {
    setPendingId(userId);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Échec de la mise à jour.");
      }
      toast({ title: successTitle, description: successDesc });
      await fetchUsers();
      return true;
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
      return false;
    } finally {
      setPendingId(null);
    }
  };

  const handleSuspend = async () => {
    if (!suspendUserId) return;
    const ok = await runUpdate(
      suspendUserId,
      { status: "Suspended" },
      "Utilisateur suspendu",
      "L'utilisateur a été suspendu et ne peut plus se connecter."
    );
    if (ok) setSuspendUserId(null);
  };

  const handleReactivate = async (userId: string) => {
    await runUpdate(
      userId,
      { status: "Active" },
      "Utilisateur réactivé",
      "Le compte est à nouveau actif."
    );
  };

  const handleChangeRole = async () => {
    if (!changeRoleUserId || !selectedRole) return;
    const ok = await runUpdate(
      changeRoleUserId,
      { role: selectedRole as Role },
      "Rôle mis à jour",
      `Le rôle a été modifié en « ${ROLE_LABELS[selectedRole as Role]} ».`
    );
    if (ok) {
      setChangeRoleUserId(null);
      setSelectedRole("");
    }
  };

  // Roles offered in the creation form (SuperAdmin only visible to SuperAdmin)
  const createRoleOptions = React.useMemo<Role[]>(
    () =>
      isSuperAdmin
        ? ALL_ROLES
        : ALL_ROLES.filter((r) => r !== ROLES.SuperAdmin),
    [isSuperAdmin]
  );

  const handleCreateUser = async () => {
    const firstName = createForm.firstName.trim();
    const lastName = createForm.lastName.trim();
    const email = createForm.email.trim().toLowerCase();
    const phone = createForm.phone.trim();

    if (!firstName || !lastName || !email || !createForm.password || !createForm.role) {
      toast({
        variant: "destructive",
        title: "Champs requis",
        description:
          "Prénom, nom, email, mot de passe et rôle sont obligatoires.",
      });
      return;
    }

    setCreating(true);
    try {
      const payload: {
        firstName: string;
        lastName: string;
        email: string;
        password: string;
        role: string;
        phone?: string;
      } = {
        firstName,
        lastName,
        email,
        password: createForm.password,
        role: createForm.role,
      };
      if (phone) payload.phone = phone;

      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Échec de la création de l'utilisateur.");
      }
      const roleLabel = ROLE_LABELS[createForm.role as Role] ?? createForm.role;
      toast({
        title: "Utilisateur créé",
        description: `Le compte ${email} a été créé avec le rôle « ${roleLabel} ».`,
      });
      setShowAddDialog(false);
      setCreateForm(EMPTY_CREATE_FORM);
      await fetchUsers();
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

  const handleDeleteUser = async () => {
    if (!deleteUserId) return;
    setPendingId(deleteUserId);
    try {
      const res = await fetch(`/api/admin/users/${deleteUserId}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(
          data.error || "Échec de la suppression de l'utilisateur."
        );
      }
      toast({
        title: "Utilisateur supprimé",
        description:
          "Le compte et toutes ses données associées ont été supprimés.",
      });
      setDeleteUserId(null);
      await fetchUsers();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description: e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setPendingId(null);
    }
  };

  // ─── Derived ──────────────────────────────────────────────────────────

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasNext = page < totalPages;
  const hasPrev = page > 1;
  const pageStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(page * PAGE_SIZE, total);

  // ─── Render helpers ───────────────────────────────────────────────────

  const canSuspend = (u: UserListItem): boolean => {
    if (u.role === ROLES.SuperAdmin) return false;
    if (sessionUser && u.id === sessionUser.id) return false;
    return u.status === "Active";
  };

  const canReactivate = (u: UserListItem): boolean => {
    return u.status === "Suspended" || u.status === "Pending" || u.status === "Deactivated";
  };

  const canChangeRole = (u: UserListItem): boolean => {
    if (!isSuperAdmin) return false;
    if (u.role === ROLES.SuperAdmin) return false;
    if (sessionUser && u.id === sessionUser.id) return false;
    return true;
  };

  const canDelete = (u: UserListItem): boolean => {
    if (u.role === ROLES.SuperAdmin && !isSuperAdmin) return false;
    if (sessionUser && u.id === sessionUser.id) return false;
    return true;
  };

  const openDetails = (userId: string) => setDetailUserId(userId);
  const openSuspend = (userId: string) => setSuspendUserId(userId);
  const openDelete = (userId: string) => setDeleteUserId(userId);
  const openChangeRole = (userId: string, currentRole: Role) => {
    setChangeRoleUserId(userId);
    setSelectedRole(currentRole);
  };

  // ─── Render ───────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="size-6 text-navy" />
            <h1 className="text-2xl font-bold text-ink">Gestion des utilisateurs</h1>
          </div>
          <Button
            onClick={() => {
              setCreateForm(EMPTY_CREATE_FORM);
              setShowAddDialog(true);
            }}
          >
            <Plus className="size-4" />
            <span className="hidden sm:inline">Ajouter un utilisateur</span>
            <span className="sm:hidden">Ajouter</span>
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Consultez, recherchez et administrez l'ensemble des comptes de la plateforme.
          Les super administrateurs ne peuvent pas être suspendus.
        </p>
      </header>

      {/* Visual notifications: new registrations targeting this tab. */}
      <AdminSectionAlerts section="users" />

      {/* Filter bar */}
      <Card>
        <CardContent className="pt-0">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="filter-role" className="text-xs text-muted-foreground">
                Rôle
              </Label>
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger id="filter-role" className="w-full">
                  <SelectValue placeholder="Tous les rôles" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les rôles</SelectItem>
                  {ALL_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-status" className="text-xs text-muted-foreground">
                Statut
              </Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger id="filter-status" className="w-full">
                  <SelectValue placeholder="Tous les statuts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  <SelectItem value="Active">Actif</SelectItem>
                  <SelectItem value="Pending">En attente</SelectItem>
                  <SelectItem value="Suspended">Suspendu</SelectItem>
                  <SelectItem value="Deactivated">Désactivé</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="filter-centre" className="text-xs text-muted-foreground">
                Centre (département)
              </Label>
              <Select value={centreFilter} onValueChange={setCentreFilter}>
                <SelectTrigger id="filter-centre" className="w-full">
                  <SelectValue placeholder="Tous les centres" />
                </SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-2rem)]">
                  <SelectItem value="all">Tous les centres</SelectItem>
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
              <Label htmlFor="filter-search" className="text-xs text-muted-foreground">
                Recherche
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="filter-search"
                  className="pl-9"
                  placeholder="Nom, prénom ou email"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      setAppliedSearch(searchInput.trim());
                    }
                  }}
                />
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                className="flex-1"
                onClick={() => setAppliedSearch(searchInput.trim())}
              >
                <Search className="size-4" />
                Rechercher
              </Button>
              <Button
                variant="outline"
                aria-label="Réinitialiser les filtres"
                onClick={() => {
                  setRoleFilter("all");
                  setStatusFilter("all");
                  setCentreFilter("all");
                  setSearchInput("");
                  setAppliedSearch("");
                }}
              >
                <RefreshCw className="size-4" />
                <span className="hidden sm:inline">Réinitialiser</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Error */}
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Erreur</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={fetchUsers}>
              Réessayer
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Loading skeleton */}
      {loading && (
        <Card>
          <CardContent className="pt-0">
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="size-9 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-3 w-1/4" />
                  </div>
                  <Skeleton className="h-6 w-20" />
                  <Skeleton className="h-6 w-20" />
                  <Skeleton className="size-8" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Empty state */}
      {!loading && !error && users.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <Users className="mx-auto size-10 text-muted-foreground/50" />
            <p className="mt-3 text-sm font-medium text-ink">Aucun utilisateur trouvé</p>
            <p className="text-xs text-muted-foreground">
              Modifiez vos filtres ou réessayez avec une autre recherche.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Results — desktop table */}
      {!loading && !error && users.length > 0 && (
        <>
          <Card className="hidden lg:block">
            <CardContent className="pt-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nom</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Centre</TableHead>
                    <TableHead>Rôle</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Inscrit le</TableHead>
                    <TableHead>Dernière connexion</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <AvatarInitials user={u} />
                          <div className="min-w-0">
                            <div className="whitespace-normal break-words font-medium text-ink">
                              {fullName(u)}
                            </div>
                            {u.recruiterProfile?.company?.legalName && (
                              <div className="truncate text-xs text-muted-foreground">
                                {u.recruiterProfile.company.legalName}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{u.email}</TableCell>
                      <TableCell>
                        {u.candidateProfile?.department ? (
                          <Badge className="bg-brand-green text-white border border-brand-green">
                            Centre de {u.candidateProfile.department}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <RoleBadge role={u.role} />
                          {disabledRoles.includes(u.role) && (
                            <Badge variant="outline" className="border-amber-400 bg-amber-50 font-medium text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
                              Connexions désactivées
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={u.status} />
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDateFr(u.createdAt)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {u.lastLoginAt ? formatDateTimeFr(u.lastLoginAt) : "Jamais"}
                      </TableCell>
                      <TableCell className="text-right">
                        <UserActionsMenu
                          user={u}
                          canSuspend={canSuspend(u)}
                          canReactivate={canReactivate(u)}
                          canChangeRole={canChangeRole(u)}
                          canDelete={canDelete(u)}
                          pending={pendingId === u.id}
                          onDetails={() => openDetails(u.id)}
                          onEdit={() => openEdit(u)}
                          onSuspend={() => openSuspend(u.id)}
                          onReactivate={() => handleReactivate(u.id)}
                          onChangeRole={() => openChangeRole(u.id, u.role)}
                          onDelete={() => openDelete(u.id)}
                          onCreateDossier={
                            u.role === ROLES.Candidate
                              ? () => setDossierCandidate(u)
                              : undefined
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Results — mobile cards */}
          <div className="space-y-3 lg:hidden">
            {users.map((u) => (
              <Card key={u.id}>
                <CardContent className="pt-0">
                  <div className="flex items-start gap-3">
                    <AvatarInitials user={u} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="whitespace-normal break-words font-semibold text-ink">
                            {fullName(u)}
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            {u.email}
                          </div>
                          {u.recruiterProfile?.company?.legalName && (
                            <div className="truncate text-xs text-muted-foreground">
                              {u.recruiterProfile.company.legalName}
                            </div>
                          )}
                        </div>
                        <UserActionsMenu
                          user={u}
                          canSuspend={canSuspend(u)}
                          canReactivate={canReactivate(u)}
                          canChangeRole={canChangeRole(u)}
                          canDelete={canDelete(u)}
                          pending={pendingId === u.id}
                          onDetails={() => openDetails(u.id)}
                          onEdit={() => openEdit(u)}
                          onSuspend={() => openSuspend(u.id)}
                          onReactivate={() => handleReactivate(u.id)}
                          onChangeRole={() => openChangeRole(u.id, u.role)}
                          onDelete={() => openDelete(u.id)}
                          onCreateDossier={
                            u.role === ROLES.Candidate
                              ? () => setDossierCandidate(u)
                              : undefined
                          }
                        />
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <RoleBadge role={u.role} />
                        <StatusBadge status={u.status} />
                        {u.candidateProfile?.department && (
                          <Badge className="bg-brand-green text-white border border-brand-green">
                            Centre de {u.candidateProfile.department}
                          </Badge>
                        )}
                        {disabledRoles.includes(u.role) && (
                          <Badge variant="outline" className="border-amber-400 bg-amber-50 font-medium text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
                            Connexions désactivées
                          </Badge>
                        )}
                      </div>

                      <Separator className="my-3" />

                      <dl className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <dt className="text-muted-foreground">Inscrit le</dt>
                          <dd className="font-medium text-ink">
                            {formatDateFr(u.createdAt)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Dernière connexion</dt>
                          <dd className="font-medium text-ink">
                            {u.lastLoginAt ? formatDateFr(u.lastLoginAt) : "Jamais"}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-xs text-muted-foreground">
              {total > 0
                ? `Affichage de ${pageStart}–${pageEnd} sur ${total} utilisateur(s)`
                : "Aucun utilisateur"}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!hasPrev || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="size-4" />
                Précédent
              </Button>
              <span className="text-xs text-muted-foreground">
                Page <span className="font-semibold text-ink">{page}</span> / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={!hasNext || loading}
                onClick={() => setPage((p) => p + 1)}
              >
                Suivant
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        </>
      )}

      {/* ─── Details dialog ──────────────────────────────────────────────── */}
      <Dialog open={!!detailUserId} onOpenChange={(o) => !o && setDetailUserId(null)}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto custom-scrollbar">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Eye className="size-5 text-navy" />
              Détails de l'utilisateur
            </DialogTitle>
            <DialogDescription>
              Informations complètes, activités associées et journal d'audit récent.
            </DialogDescription>
          </DialogHeader>

          {detailLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-16 w-full" />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 w-full" />
                ))}
              </div>
              <Skeleton className="h-32 w-full" />
            </div>
          ) : detail ? (
            <div className="space-y-5">
              {/* Identity */}
              <section className="rounded-lg border border-border bg-surface p-4">
                <div className="flex items-start gap-3">
                  <AvatarInitials user={detail} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold text-ink">{fullName(detail)}</h3>
                      <RoleBadge role={detail.role} />
                      <StatusBadge status={detail.status} />
                    </div>
                    <div className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Mail className="size-4" />
                        <span className="truncate text-ink">{detail.email}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Phone className="size-4" />
                        <span className="text-ink">{detail.phone ?? "—"}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Calendar className="size-4" />
                        <span className="text-ink">
                          Inscrit le {formatDateFr(detail.createdAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <UserCheck className="size-4" />
                        <span className="text-ink">
                          Dernière connexion :{" "}
                          {detail.lastLoginAt ? formatDateTimeFr(detail.lastLoginAt) : "Jamais"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Profile-specific */}
              {detail.candidateProfile && (
                <section className="rounded-lg border border-border p-4">
                  <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                    <Users className="size-4 text-brand" />
                    Profil candidat
                  </h4>
                  <div className="grid gap-2 text-sm sm:grid-cols-2">
                    <Field label="Poste recherché" value={detail.candidateProfile.desiredJob} />
                    <Field label="Secteur" value={detail.candidateProfile.sector} />
                    <Field label="Ville" value={detail.candidateProfile.city} />
                    <Field label="Nationalité" value={detail.candidateProfile.nationality} />
                    <Field
                      label="Pays de résidence"
                      value={detail.candidateProfile.residenceCountry}
                    />
                    <Field
                      label="Centre de formation (département)"
                      value={
                        detail.candidateProfile.department
                          ? `Centre de ${detail.candidateProfile.department}`
                          : null
                      }
                    />
                    <Field label="Profession" value={detail.candidateProfile.profession} />
                    <Field
                      label="Région italienne souhaitée"
                      value={detail.candidateProfile.preferredItalianRegion}
                    />
                    <Field
                      label="Niveau d'études"
                      value={detail.candidateProfile.educationLevel}
                    />
                    <Field
                      label="Niveau d'italien"
                      value={detail.candidateProfile.italianLevel ?? "—"}
                    />
                  </div>
                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
                      <span>Profil complété</span>
                      <span className="font-semibold text-ink">
                        {detail.candidateProfile.completionPct}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-brand transition-all"
                        style={{ width: `${detail.candidateProfile.completionPct}%` }}
                      />
                    </div>
                  </div>
                </section>
              )}

              {detail.recruiterProfile && (
                <section className="rounded-lg border border-border p-4">
                  <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                    <Building2 className="size-4 text-brand" />
                    Profil entreprise
                  </h4>
                  <div className="grid gap-2 text-sm sm:grid-cols-2">
                    <Field
                      label="Entreprise"
                      value={detail.recruiterProfile.company?.legalName ?? "—"}
                    />
                    <Field
                      label="Statut entreprise"
                      value={
                        detail.recruiterProfile.company
                          ? COMPANY_STATUS_LABELS[detail.recruiterProfile.company.status] ??
                            detail.recruiterProfile.company.status
                          : "—"
                      }
                    />
                    <Field
                      label="Fonction"
                      value={detail.recruiterProfile.jobTitle ?? "—"}
                    />
                    <Field
                      label="Responsable"
                      value={detail.recruiterProfile.responsibleName ?? "—"}
                    />
                  </div>
                </section>
              )}

              {detail.trainerProfile && (
                <section className="rounded-lg border border-border p-4">
                  <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                    <GraduationCap className="size-4 text-brand" />
                    Profil formateur
                  </h4>
                  <div className="grid gap-2 text-sm sm:grid-cols-2">
                    <Field
                      label="Spécialités"
                      value={detail.trainerProfile.specialties ?? "—"}
                    />
                    <Field
                      label="Statut"
                      value={detail.trainerProfile.isActive ? "Actif" : "Inactif"}
                    />
                  </div>
                  {detail.trainerProfile.bio && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {detail.trainerProfile.bio}
                    </p>
                  )}
                </section>
              )}

              {/* Counts */}
              {detailCounts && (
                <section>
                  <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                    <ClipboardList className="size-4 text-navy" />
                    Activités associées
                  </h4>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    <StatTile
                      icon={Send}
                      label="Candidatures"
                      value={detailCounts.applications ?? 0}
                    />
                    <StatTile
                      icon={FileText}
                      label="Documents"
                      value={detailCounts.candidateDocuments ?? 0}
                    />
                    <StatTile
                      icon={GraduationCap}
                      label="Inscriptions"
                      value={detailCounts.enrollments ?? 0}
                    />
                    <StatTile
                      icon={Award}
                      label="Certificats"
                      value={detailCounts.certificates ?? 0}
                    />
                    <StatTile
                      icon={Briefcase}
                      label="Offres créées"
                      value={detailCounts.jobOffers ?? 0}
                    />
                    <StatTile
                      icon={Users}
                      label="Entretiens (entreprise)"
                      value={detailCounts.interviewsAsRecruiter ?? 0}
                    />
                    <StatTile
                      icon={Plane}
                      label="Dossiers immigration"
                      value={
                        (detailCounts.immigrationCasesAsAgent ?? 0) +
                        (detailCounts.immigrationCasesAsCandidate ?? 0)
                      }
                    />
                    <StatTile
                      icon={CreditCard}
                      label="Paiements"
                      value={detailCounts.payments ?? 0}
                    />
                    <StatTile
                      icon={MessageSquare}
                      label="Messages envoyés"
                      value={detailCounts.messagesSent ?? 0}
                    />
                    <StatTile
                      icon={Bell}
                      label="Notifications"
                      value={detailCounts.notifications ?? 0}
                    />
                    <StatTile
                      icon={GraduationCap}
                      label="Cours créés"
                      value={detailCounts.coursesCreated ?? 0}
                    />
                    <StatTile
                      icon={FileText}
                      label="Examens passés"
                      value={detailCounts.examAttempts ?? 0}
                    />
                  </div>
                </section>
              )}

              {/* Audit trail */}
              {detailAuditTrail.length > 0 && (
                <section>
                  <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                    <ShieldAlert className="size-4 text-italian-red" />
                    Journal d'audit récent
                  </h4>
                  <ul className="max-h-72 space-y-2 overflow-y-auto custom-scrollbar rounded-lg border border-border bg-surface p-3">
                    {detailAuditTrail.map((entry) => (
                      <li
                        key={entry.id}
                        className="flex items-start gap-3 border-b border-border pb-2 text-sm last:border-b-0 last:pb-0"
                      >
                        <div className="mt-0.5 size-2 shrink-0 rounded-full bg-navy/50" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <code className="rounded bg-card px-1.5 py-0.5 text-xs font-medium text-ink">
                              {entry.action}
                            </code>
                            <span className="text-xs text-muted-foreground">
                              {formatDateTimeFr(entry.createdAt)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-muted-foreground">
                            {entry.actor
                              ? `par ${fullName(entry.actor)}`
                              : "Système"}
                            {entry.ipAddress && ` · IP ${entry.ipAddress}`}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Aucune donnée disponible.
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailUserId(null)}>
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Suspend confirmation ─────────────────────────────────────────── */}
      <AlertDialog
        open={!!suspendUserId}
        onOpenChange={(o) => !o && setSuspendUserId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Suspendre cet utilisateur ?</AlertDialogTitle>
            <AlertDialogDescription>
              {suspendTarget ? (
                <>
                  Vous êtes sur le point de suspendre{" "}
                  <span className="font-semibold text-ink">{fullName(suspendTarget)}</span>.
                  L'utilisateur ne pourra plus se connecter à la plateforme tant que son
                  compte restera suspendu. Cette action peut être annulée à tout moment
                  via « Réactiver ».
                </>
              ) : (
                "Cette action suspendra l'utilisateur sélectionné."
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pendingId === suspendUserId}>
              Annuler
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pendingId === suspendUserId}
              onClick={(e) => {
                e.preventDefault();
                void handleSuspend();
              }}
              className="bg-italian-red text-white hover:bg-italian-red/90"
            >
              {pendingId === suspendUserId ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Suspension…
                </>
              ) : (
                <>
                  <UserX className="size-4" />
                  Suspendre
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ─── Delete confirmation ──────────────────────────────────────────── */}
      <AlertDialog
        open={!!deleteUserId}
        onOpenChange={(o) => !o && setDeleteUserId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cet utilisateur ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est définitive : profil, documents, candidatures,
              formations, dossiers d'immigration, messages et paiements de cet
              utilisateur seront supprimés.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pendingId === deleteUserId}>
              Annuler
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={pendingId === deleteUserId}
              onClick={(e) => {
                e.preventDefault();
                void handleDeleteUser();
              }}
              className="bg-italian-red text-white hover:bg-italian-red/90"
            >
              {pendingId === deleteUserId ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Suppression…
                </>
              ) : (
                <>
                  <Trash2 className="size-4" />
                  Supprimer
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ─── Edit user dialog (modifier un utilisateur — tout le cursus) ──── */}
      <Dialog open={!!editUserId} onOpenChange={(o) => !o && closeEdit()}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="size-5 text-navy" />
              Modifier l'utilisateur
            </DialogTitle>
            <DialogDescription>
              {editTarget ? (
                <>
                  Modifiez l'ensemble des informations de{" "}
                  <span className="font-semibold text-ink">
                    {fullName(editTarget)}
                  </span>{" "}
                  ({editTarget.email}) : compte, statut et cursus complet
                  (centre de formation, langues, métier, niveaux…). Laissez le
                  champ mot de passe vide pour conserver le mot de passe actuel.
                </>
              ) : (
                "Modifiez les informations de l'utilisateur."
              )}
            </DialogDescription>
          </DialogHeader>

          {editProfileLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Chargement du cursus…
            </div>
          ) : (
            <div className="space-y-6">
              {/* ── Section : Compte ─────────────────────────────────────── */}
              <section className="space-y-3">
                <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Shield className="size-3.5 text-navy" />
                  Compte
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-firstname">Prénom *</Label>
                    <Input
                      id="edit-firstname"
                      value={editForm.firstName}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, firstName: e.target.value }))
                      }
                      placeholder="Aïssatou"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-lastname">Nom *</Label>
                    <Input
                      id="edit-lastname"
                      value={editForm.lastName}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, lastName: e.target.value }))
                      }
                      placeholder="Diallo"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-email">Adresse email *</Label>
                  <Input
                    id="edit-email"
                    type="email"
                    value={editForm.email}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, email: e.target.value }))
                    }
                    placeholder="vous@exemple.com"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-phone">Téléphone</Label>
                    <Input
                      id="edit-phone"
                      value={editForm.phone}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, phone: e.target.value }))
                      }
                      placeholder="+221 77 000 00 00"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-preflang" className="flex items-center gap-1.5">
                      <Globe className="size-3.5 text-muted-foreground" />
                      Langue préférée
                    </Label>
                    <Select
                      value={editForm.preferredLang}
                      onValueChange={(v) =>
                        setEditForm((f) => ({ ...f, preferredLang: v }))
                      }
                    >
                      <SelectTrigger id="edit-preflang" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fr">Français</SelectItem>
                        <SelectItem value="it">Italien</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-status">Statut</Label>
                    <Select
                      value={editForm.status}
                      onValueChange={(v) =>
                        setEditForm((f) => ({ ...f, status: v as UserStatus }))
                      }
                    >
                      <SelectTrigger id="edit-status" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EDIT_STATUS_OPTIONS.map((s) => (
                          <SelectItem key={s} value={s}>
                            {STATUS_LABELS[s]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {isSuperAdmin && (
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-role">Rôle</Label>
                      <Select
                        value={editForm.role}
                        onValueChange={(v) =>
                          setEditForm((f) => ({ ...f, role: v as Role }))
                        }
                      >
                        <SelectTrigger id="edit-role" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ALL_ROLES.map((r) => (
                            <SelectItem key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-password">Nouveau mot de passe</Label>
                  <Input
                    id="edit-password"
                    type="password"
                    value={editForm.password}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, password: e.target.value }))
                    }
                    placeholder="Min. 8 caractères — vide = inchangé"
                    autoComplete="new-password"
                  />
                  <p className="text-xs text-muted-foreground">
                    Renseignez ce champ uniquement pour réinitialiser le mot de
                    passe de l'utilisateur.
                  </p>
                </div>
              </section>

              {/* ── Section : Cursus candidat ────────────────────────────── */}
              {editForm.role === ROLES.Candidate && (
                <section className="space-y-3">
                  <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <GraduationCap className="size-3.5 text-navy" />
                    Cursus candidat
                  </h4>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-dob">Date de naissance</Label>
                      <Input
                        id="edit-dob"
                        type="date"
                        value={editForm.dateOfBirth}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            dateOfBirth: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-nationality">Nationalité</Label>
                      <Select
                        value={editForm.nationality || NONE_VALUE}
                        onValueChange={(v) =>
                          setEditForm((f) => ({
                            ...f,
                            nationality: v === NONE_VALUE ? "" : v,
                          }))
                        }
                      >
                        <SelectTrigger id="edit-nationality" className="w-full">
                          <SelectValue placeholder="Choisir…" />
                        </SelectTrigger>
                        <SelectContent className="max-w-[calc(100vw-6rem)]">
                          <SelectItem value={NONE_VALUE}>— Non renseigné —</SelectItem>
                          {COUNTRIES.map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-residence">Pays de résidence</Label>
                      <Select
                        value={editForm.residenceCountry || NONE_VALUE}
                        onValueChange={(v) =>
                          setEditForm((f) => ({
                            ...f,
                            residenceCountry: v === NONE_VALUE ? "" : v,
                          }))
                        }
                      >
                        <SelectTrigger id="edit-residence" className="w-full">
                          <SelectValue placeholder="Choisir…" />
                        </SelectTrigger>
                        <SelectContent className="max-w-[calc(100vw-6rem)]">
                          <SelectItem value={NONE_VALUE}>— Non renseigné —</SelectItem>
                          {COUNTRIES.map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-city">Ville</Label>
                      <Input
                        id="edit-city"
                        value={editForm.city}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, city: e.target.value }))
                        }
                        placeholder="Dakar"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-profession" className="flex items-center gap-1.5">
                      <Briefcase className="size-3.5 text-muted-foreground" />
                      Métier souhaité (profession)
                    </Label>
                    <Select
                      value={editForm.profession || NONE_VALUE}
                      onValueChange={(v) =>
                        setEditForm((f) => ({
                          ...f,
                          profession: v === NONE_VALUE ? "" : v,
                        }))
                      }
                    >
                      <SelectTrigger id="edit-profession" className="w-full">
                        <SelectValue placeholder="Choisir une profession…" />
                      </SelectTrigger>
                      <SelectContent className="max-w-[calc(100vw-6rem)]">
                        <SelectItem value={NONE_VALUE}>— Non renseigné —</SelectItem>
                        {PROFESSION_GROUPS.map((g) => (
                          <SelectGroup key={g.group}>
                            <SelectLabel>{g.group}</SelectLabel>
                            {g.professions.map((p) => (
                              <SelectItem
                                key={p}
                                value={p}
                                className="whitespace-normal text-left"
                              >
                                {p}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-education" className="flex items-center gap-1.5">
                      <GraduationCap className="size-3.5 text-muted-foreground" />
                      Niveau d'études
                    </Label>
                    <Select
                      value={editForm.educationLevel || NONE_VALUE}
                      onValueChange={(v) =>
                        setEditForm((f) => ({
                          ...f,
                          educationLevel: v === NONE_VALUE ? "" : v,
                        }))
                      }
                    >
                      <SelectTrigger id="edit-education" className="w-full">
                        <SelectValue placeholder="Choisir…" />
                      </SelectTrigger>
                      <SelectContent className="max-w-[calc(100vw-6rem)]">
                        <SelectItem value={NONE_VALUE}>— Non renseigné —</SelectItem>
                        {EDUCATION_LEVEL_OPTIONS.map((l) => (
                          <SelectItem
                            key={l}
                            value={l}
                            className="whitespace-normal text-left"
                          >
                            {l}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-department" className="flex items-center gap-1.5">
                      <Home className="size-3.5 text-muted-foreground" />
                      Département (centre de formation)
                    </Label>
                    <Select
                      value={editForm.department || NONE_VALUE}
                      onValueChange={(v) =>
                        setEditForm((f) => ({
                          ...f,
                          department: v === NONE_VALUE ? "" : v,
                        }))
                      }
                    >
                      <SelectTrigger id="edit-department" className="w-full">
                        <SelectValue placeholder="Choisir votre département…" />
                      </SelectTrigger>
                      <SelectContent className="max-w-[calc(100vw-6rem)]">
                        <SelectItem value={NONE_VALUE}>— Non renseigné —</SelectItem>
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
                    <Label htmlFor="edit-region" className="flex items-center gap-1.5">
                      <Plane className="size-3.5 text-muted-foreground" />
                      Région italienne souhaitée
                    </Label>
                    <Select
                      value={editForm.preferredItalianRegion || NONE_VALUE}
                      onValueChange={(v) =>
                        setEditForm((f) => ({
                          ...f,
                          preferredItalianRegion: v === NONE_VALUE ? "" : v,
                        }))
                      }
                    >
                      <SelectTrigger id="edit-region" className="w-full">
                        <SelectValue placeholder="Choisir une région…" />
                      </SelectTrigger>
                      <SelectContent className="max-w-[calc(100vw-6rem)]">
                        <SelectItem value={NONE_VALUE}>— Non renseigné —</SelectItem>
                        {ITALIAN_REGIONS.map((r) => (
                          <SelectItem key={r} value={r}>
                            {r}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-italian">Niveau d'italien</Label>
                      <Select
                        value={editForm.italianLevel}
                        onValueChange={(v) =>
                          setEditForm((f) => ({ ...f, italianLevel: v }))
                        }
                      >
                        <SelectTrigger id="edit-italian" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ITALIAN_LEVELS_LIST.map((l) => (
                            <SelectItem key={l} value={l}>
                              {l}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-languages" className="flex items-center gap-1.5">
                        <Globe className="size-3.5 text-muted-foreground" />
                        Langues
                      </Label>
                      <Input
                        id="edit-languages"
                        value={editForm.languages}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            languages: e.target.value,
                          }))
                        }
                        placeholder="Wolof, Français, Italien…"
                      />
                      <p className="text-xs text-muted-foreground">
                        Séparez les langues par des virgules.
                      </p>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={closeEdit} disabled={savingEdit}>
              Annuler
            </Button>
            <Button
              onClick={() => void handleEditUser()}
              disabled={savingEdit || editProfileLoading}
              className="bg-brand hover:bg-brand/90"
            >
              {savingEdit ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Enregistrement…
                </>
              ) : (
                <>
                  <Pencil className="size-4" />
                  Enregistrer
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Change role dialog ───────────────────────────────────────────── */}
      <Dialog
        open={!!changeRoleUserId}
        onOpenChange={(o) => {
          if (!o) {
            setChangeRoleUserId(null);
            setSelectedRole("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="size-5 text-navy" />
              Changer le rôle
            </DialogTitle>
            <DialogDescription>
              {changeRoleTarget ? (
                <>
                  Modifiez le rôle de{" "}
                  <span className="font-semibold text-ink">
                    {fullName(changeRoleTarget)}
                  </span>
                  . Cette opération est réservée au super administrateur et sera
                  consignée dans le journal d'audit.
                </>
              ) : (
                "Sélectionnez un nouveau rôle pour cet utilisateur."
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <Label htmlFor="role-select" className="text-xs text-muted-foreground">
              Nouveau rôle
            </Label>
            <Select value={selectedRole} onValueChange={setSelectedRole}>
              <SelectTrigger id="role-select" className="w-full">
                <SelectValue placeholder="Sélectionner un rôle" />
              </SelectTrigger>
              <SelectContent>
                {ALL_ROLES.filter((r) => r !== ROLES.SuperAdmin).map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {changeRoleTarget && selectedRole === changeRoleTarget.role && (
              <p className="text-xs text-muted-foreground">
                Ce rôle est déjà attribué à l'utilisateur.
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setChangeRoleUserId(null);
                setSelectedRole("");
              }}
              disabled={pendingId === changeRoleUserId}
            >
              Annuler
            </Button>
            <Button
              disabled={
                pendingId === changeRoleUserId ||
                !selectedRole ||
                (!!changeRoleTarget && selectedRole === changeRoleTarget.role)
              }
              onClick={() => void handleChangeRole()}
            >
              {pendingId === changeRoleUserId ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Enregistrement…
                </>
              ) : (
                <>
                  <ShieldCheck className="size-4" />
                  Confirmer
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Add user dialog (creation form) ────────────────────────────── */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="size-5 text-navy" />
              Ajouter un utilisateur
            </DialogTitle>
            <DialogDescription>
              Créez un compte directement depuis le back-office. Le compte sera
              actif immédiatement après la création.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="create-firstname">Prénom *</Label>
                <Input
                  id="create-firstname"
                  value={createForm.firstName}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, firstName: e.target.value }))
                  }
                  placeholder="Ex. Awa"
                  disabled={creating}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-lastname">Nom *</Label>
                <Input
                  id="create-lastname"
                  value={createForm.lastName}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, lastName: e.target.value }))
                  }
                  placeholder="Ex. Ndiaye"
                  disabled={creating}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-email">Email *</Label>
              <Input
                id="create-email"
                type="email"
                value={createForm.email}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, email: e.target.value }))
                }
                placeholder="utilisateur@exemple.com"
                disabled={creating}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-phone">Téléphone</Label>
              <Input
                id="create-phone"
                type="tel"
                value={createForm.phone}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, phone: e.target.value }))
                }
                placeholder="Optionnel"
                disabled={creating}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-password">Mot de passe *</Label>
              <Input
                id="create-password"
                type="password"
                value={createForm.password}
                onChange={(e) =>
                  setCreateForm((f) => ({ ...f, password: e.target.value }))
                }
                disabled={creating}
              />
              <p className="text-xs text-muted-foreground">
                8 caractères min., au moins 1 lettre et 1 chiffre
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-role">Rôle *</Label>
              <Select
                value={createForm.role}
                onValueChange={(v) =>
                  setCreateForm((f) => ({ ...f, role: v }))
                }
                disabled={creating}
              >
                <SelectTrigger id="create-role" className="w-full">
                  <SelectValue placeholder="Sélectionner un rôle" />
                </SelectTrigger>
                <SelectContent>
                  {createRoleOptions.map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowAddDialog(false)}
              disabled={creating}
            >
              Annuler
            </Button>
            <Button onClick={() => void handleCreateUser()} disabled={creating}>
              {creating ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Création…
                </>
              ) : (
                <>
                  <Plus className="size-4" />
                  Créer l'utilisateur
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create the candidate's administrative dossier (immigration case) */}
      <CreateCaseDialog
        open={dossierCandidate !== null}
        onOpenChange={(o) => !o && setDossierCandidate(null)}
        onSuccess={async (msg) => {
          setDossierCandidate(null);
          toast({ title: "Succès", description: msg });
          await fetchUsers();
        }}
        preselectedCandidate={
          dossierCandidate
            ? {
                id: dossierCandidate.id,
                firstName: dossierCandidate.firstName,
                lastName: dossierCandidate.lastName,
                email: dossierCandidate.email,
              }
            : null
        }
      />
    </div>
  );
}

// ─── Field helper ──────────────────────────────────────────────────────────

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium text-ink">{value ?? "—"}</dd>
    </div>
  );
}

// ─── Per-user actions menu ─────────────────────────────────────────────────

interface UserActionsMenuProps {
  user: UserListItem;
  canSuspend: boolean;
  canReactivate: boolean;
  canChangeRole: boolean;
  canDelete: boolean;
  pending: boolean;
  onDetails: () => void;
  onEdit: () => void;
  onSuspend: () => void;
  onReactivate: () => void;
  onChangeRole: () => void;
  onDelete: () => void;
  /** Candidates only: open the "Nouveau dossier administratif" dialog. */
  onCreateDossier?: () => void;
}

function UserActionsMenu({
  user,
  canSuspend,
  canReactivate,
  canChangeRole,
  canDelete,
  pending,
  onDetails,
  onEdit,
  onSuspend,
  onReactivate,
  onChangeRole,
  onDelete,
  onCreateDossier,
}: UserActionsMenuProps) {
  const isSuperAdmin = user.role === ROLES.SuperAdmin;
  // Controlled menu so the dropdown can be closed before opening the
  // delete confirmation dialog (avoids focus conflicts between Radix
  // primitives).
  const [menuOpen, setMenuOpen] = React.useState(false);
  const closeMenu = () => setMenuOpen(false);
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={`Actions pour ${fullName(user)}`}
          disabled={pending}
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <MoreVertical className="size-4" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Actions
        </DropdownMenuLabel>
        <DropdownMenuItem
          onSelect={() => {
            closeMenu();
            onDetails();
          }}
        >
          <Eye className="size-4" />
          Voir détails
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            closeMenu();
            onEdit();
          }}
        >
          <Pencil className="size-4" />
          Modifier
        </DropdownMenuItem>
        {onCreateDossier && (
          <DropdownMenuItem
            onSelect={() => {
              closeMenu();
              onCreateDossier();
            }}
          >
            <Plane className="size-4" />
            Créer le dossier administratif
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            closeMenu();
            onSuspend();
          }}
          disabled={!canSuspend}
          className="text-italian-red focus:text-italian-red"
        >
          <UserX className="size-4" />
          Suspendre
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            closeMenu();
            onReactivate();
          }}
          disabled={!canReactivate}
        >
          <UserCheck className="size-4" />
          Réactiver
        </DropdownMenuItem>
        {canChangeRole && (
          <DropdownMenuItem
            onSelect={() => {
              closeMenu();
              onChangeRole();
            }}
          >
            <Shield className="size-4" />
            Changer le rôle
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            closeMenu();
            onDelete();
          }}
          disabled={!canDelete}
          className="text-italian-red focus:text-italian-red focus:bg-italian-red/10"
        >
          <Trash2 className="size-4" />
          Supprimer
        </DropdownMenuItem>
        {isSuperAdmin && (
          <div className="px-2 py-1.5 text-[11px] text-muted-foreground">
            Les super administrateurs ne peuvent pas être suspendus.
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
