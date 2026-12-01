"use client";

import * as React from "react";
import {
  LayoutDashboard,
  Users,
  Building2,
  Briefcase,
  Send,
  GraduationCap,
  Plane,
  CreditCard,
  Wallet,
  FileText,
  ScrollText,
  Settings,
  ShieldCheck,
  Zap,
  Video,
  MessageSquare,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSiteRouter } from "@/lib/site-router";
import { useSession } from "@/lib/auth/session-provider";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ROLE_LABELS } from "@/lib/permissions";
import { Logo } from "../logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { Menu, LogOut, Moon, Sun } from "lucide-react";
import { useScopedTheme } from "@/lib/theme-scope";

export type AdminSection =
  | "overview"
  | "users"
  | "companies"
  | "offers"
  | "applications"
  | "training"
  | "immigration"
  | "payments"
  | "forfait"
  | "cms"
  | "audit"
  | "automation"
  | "videos"
  | "messages"
  | "settings";

export interface AdminNavSection {
  id: AdminSection;
  label: string;
  icon: LucideIcon;
  lot?: string;
}

export const adminNav: AdminNavSection[] = [
  { id: "overview", label: "Tableau de bord", icon: LayoutDashboard },
  { id: "users", label: "Utilisateurs", icon: Users },
  { id: "companies", label: "Entreprises", icon: Building2 },
  { id: "offers", label: "Offres d'emploi", icon: Briefcase },
  { id: "applications", label: "Candidatures", icon: Send },
  { id: "training", label: "Formations", icon: GraduationCap },
  { id: "immigration", label: "Dossier Mobilité", icon: Plane },
  { id: "payments", label: "Paiements", icon: CreditCard },
  { id: "forfait", label: "Forfait Formation", icon: Wallet },
  { id: "cms", label: "Contenu (CMS)", icon: FileText },
  { id: "audit", label: "Journaux d'audit", icon: ScrollText },
  { id: "automation", label: "Automatisations", icon: Zap },
  { id: "videos", label: "Médiathèque", icon: Video },
  { id: "messages", label: "Messagerie", icon: MessageSquare },
  { id: "settings", label: "Paramètres", icon: Settings },
];

interface AdminShellProps {
  section: AdminSection;
  children: React.ReactNode;
}

// ─── Admin visual notifications (sidebar badges) ─────────────────────────────

interface AdminNotification {
  id: string;
  title: string;
  message: string;
  link: string | null;
  createdAt: string;
}

/**
 * Extract the back-office section targeted by a notification link.
 * Supports "dashboard?section=users", "/admin/companies" and legacy links.
 */
function sectionFromLink(link: string | null): string | null {
  if (!link) return null;
  const m = link.match(/section=([\w]+)/);
  if (m) return m[1];
  const legacy = link.match(/\/admin\/(\w+)/);
  if (legacy) return legacy[1] === "payments" ? "payments" : legacy[1];
  return null;
}

/**
 * Poll the admin's unread in-app notifications and expose one badge count per
 * back-office section (Utilisateurs, Entreprises, Forfait, Messagerie…).
 * The badge disappears once the corresponding notifications are marked read
 * by the section component (AdminSectionAlerts).
 */
function useAdminNotificationCounts() {
  const [counts, setCounts] = React.useState<Record<string, number>>({});

  const load = React.useCallback(async () => {
    try {
      const res = await fetch("/api/notifications?unread=true&pageSize=200", {
        credentials: "include",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { notifications?: AdminNotification[] };
      const next: Record<string, number> = {};
      for (const n of data.notifications ?? []) {
        const s = sectionFromLink(n.link);
        if (s) next[s] = (next[s] ?? 0) + 1;
      }
      setCounts(next);
    } catch {
      // Badge refresh is best-effort.
    }
  }, []);

  React.useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 30000);
    return () => clearInterval(timer);
  }, [load]);

  return { counts, refresh: load };
}

export function AdminShell({ section, children }: AdminShellProps) {
  const { navigate } = useSiteRouter();
  const { user, signOut } = useSession();
  // Dark mode is scoped to the admin dashboard only: the candidate keeps
  // their own preference and the public site always stays light.
  const { theme, toggleTheme } = useScopedTheme("admin");
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const { counts } = useAdminNotificationCounts();

  const initials = user
    ? ((user.firstName?.[0] ?? "") + (user.lastName?.[0] ?? "")).toUpperCase() || user.email[0].toUpperCase()
    : "";

  const go = (s: AdminSection) => {
    setMobileOpen(false);
    navigate("dashboard", { section: s });
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("home");
  };

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="border-b border-black/10 p-4">
        <div className="flex items-center gap-3">
          <Avatar className="h-10 w-10 border border-black/20">
            <AvatarFallback className="bg-black/10 text-black">{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-black">
              {user ? `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || user.email : ""}
            </div>
            <Badge variant="secondary" className="mt-0.5 border-transparent bg-black/10 text-[10px] font-normal text-black">
              {user ? ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] ?? user.role : ""}
            </Badge>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 custom-scrollbar">
        <ul className="space-y-0.5">
          {adminNav.map((item) => {
            const active = section === item.id;
            const badgeCount = counts[item.id] ?? 0;
            return (
              <li key={item.id}>
                <button
                  onClick={() => go(item.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-black hover:bg-black/10 hover:text-black"
                  )}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.lot && !active && (
                    <span className="rounded bg-black/10 px-1.5 py-0.5 text-[9px] font-semibold text-black/70">
                      {item.lot}
                    </span>
                  )}
                  {badgeCount > 0 && !active && (
                    <span
                      aria-label={`${badgeCount} notification${badgeCount > 1 ? "s" : ""}`}
                      className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-italian-red px-1.5 text-[10px] font-bold text-white"
                    >
                      {badgeCount > 9 ? "9+" : badgeCount}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="space-y-1 border-t border-black/10 p-3">
        <Button
          variant="ghost"
          className="w-full justify-start text-black/80 hover:bg-black/10 hover:text-black"
          onClick={toggleTheme}
        >
          {theme === "dark" ? <Sun className="mr-2 h-4 w-4" /> : <Moon className="mr-2 h-4 w-4" />}
          {theme === "dark" ? "Mode clair" : "Mode sombre"}
        </Button>
        <Button variant="ghost" className="w-full justify-start text-black/80 hover:bg-black/10 hover:text-black" onClick={handleSignOut}>
          <LogOut className="mr-2 h-4 w-4" />
          Se déconnecter
        </Button>
      </div>
    </div>
  );

  const activeItem = adminNav.find((n) => n.id === section);

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-black/10 bg-gold text-black lg:block">
        <div className="flex h-16 items-center border-b border-black/10 px-5">
          <button onClick={() => navigate("home")} aria-label="Accueil COORIZON" className="flex items-center gap-2">
            <Logo size="sm" />
            <span className="rounded bg-primary px-1.5 py-0.5 text-[9px] font-bold uppercase text-primary-foreground">Admin</span>
          </button>
        </div>
        {SidebarContent}
      </aside>

      <div className="flex h-16 items-center justify-between border-b border-border bg-card px-4 lg:hidden">
        <button onClick={() => navigate("home")} aria-label="Accueil COORIZON" className="flex items-center gap-2">
          <Logo size="sm" />
          <span className="rounded bg-primary px-1.5 py-0.5 text-[9px] font-bold uppercase text-primary-foreground">Admin</span>
        </button>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Ouvrir le menu">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[280px] border-r border-black/10 bg-gold p-0 text-black">
            <SheetTitle className="sr-only">Menu administrateur</SheetTitle>
            <div className="flex h-16 items-center border-b border-black/10 px-5">
              <Logo size="sm" />
            </div>
            {SidebarContent}
          </SheetContent>
        </Sheet>
      </div>

      <div className="lg:pl-64">
        <main className="w-full px-4 py-8 sm:px-6 lg:px-10">
          <div className="mb-6 flex items-center gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-foreground" />
            <span>Back-office</span>
            <span>/</span>
            <span className="font-medium text-foreground">{activeItem?.label}</span>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
