"use client";

import * as React from "react";
import { useSiteRouter } from "@/lib/site-router";
import { useSession } from "@/lib/auth/session-provider";
import {
  CandidateShell,
  UNPAID_ALLOWED_SECTIONS,
  type DashboardSection,
} from "../dashboard/candidate-shell";
import { CandidateForfait } from "../dashboard/candidate-forfait";
import { CandidateOverview } from "../dashboard/candidate-overview";
import { CandidateProfile } from "../dashboard/candidate-profile";
import { CandidateDocuments } from "../dashboard/candidate-documents";
import { CandidateApplications } from "../dashboard/candidate-applications";
import { CandidateSettings } from "../dashboard/candidate-settings";
import { ComingSoonCard } from "../dashboard/coming-soon";
import { RecruiterShell, RecruiterPendingScreen, type RecruiterSection } from "../dashboard/recruiter-shell";
import { RecruiterOverview } from "../dashboard/recruiter-overview";
import { RecruiterCompany } from "../dashboard/recruiter-company";
import { RecruiterOffers } from "../dashboard/recruiter-offers";
import { RecruiterApplications } from "../dashboard/recruiter-applications";
import { RecruiterInterviews } from "../dashboard/recruiter-interviews";
import { RecruiterSettings } from "../dashboard/recruiter-settings";
import { AdminShell, type AdminSection } from "../dashboard/admin-shell";
import { AdminOverview } from "../dashboard/admin-overview";
import { AdminUsers } from "../dashboard/admin-users";
import { AdminCompanies } from "../dashboard/admin-companies";
import { AdminOffers } from "../dashboard/admin-offers";
import { AdminApplications } from "../dashboard/admin-applications";
import { AdminCms } from "../dashboard/admin-cms";
import { AdminAudit } from "../dashboard/admin-audit";
import { AdminSettings } from "../dashboard/admin-settings";
import { TrainerShell, type TrainerSection } from "../dashboard/trainer-shell";
import { TrainerOverview } from "../dashboard/trainer-overview";
import { TrainerCourses } from "../dashboard/trainer-courses";
import { TrainerLessons } from "../dashboard/trainer-lessons";
import { TrainerLearners } from "../dashboard/trainer-learners";
import { TrainerExams } from "../dashboard/trainer-exams";
import { TrainerSettings } from "../dashboard/trainer-settings";
import { CandidateMyTraining } from "../dashboard/candidate-my-training";
import { CandidateExams } from "../dashboard/candidate-exams";
import { CandidateCertificates } from "../dashboard/candidate-certificates";
import { CandidateImmigration } from "../dashboard/candidate-immigration";
import { CandidatePayments } from "../dashboard/candidate-payments";
import { CandidateNotifications } from "../dashboard/candidate-notifications";
import { CandidateMessaging } from "../dashboard/candidate-messaging";
import { AgentShell, type AgentSection } from "../dashboard/agent-shell";
import { AgentOverview } from "../dashboard/agent-overview";
import { AgentCases } from "../dashboard/agent-cases";
import { AgentCaseDetail } from "../dashboard/agent-case-detail";
import { AgentDeadlines } from "../dashboard/agent-deadlines";
import { AgentCandidates } from "../dashboard/agent-candidates";
import { AgentSettings } from "../dashboard/agent-settings";
import { AdminImmigration } from "../dashboard/admin-immigration";
import { AdminPayments } from "../dashboard/admin-payments";
import { AdminForfait } from "../dashboard/admin-forfait";
import { AdminMessaging } from "../dashboard/admin-messaging";
import { AdminAutomation } from "../dashboard/admin-automation";
import { AdminTraining } from "../dashboard/admin-training";
import { AdminVideos } from "../dashboard/admin-videos";
import { CandidateAccessProvider, useCandidateAccess } from "@/lib/candidate-access";
import { ForfaitGate } from "../dashboard/candidate-forfait-gate";

const CANDIDATE_SECTIONS: DashboardSection[] = [
  "overview", "profile", "documents", "applications",
  "training", "exams", "certificates", "immigration", "payments",
  "messages", "notifications", "settings", "forfait",
];

const RECRUITER_SECTIONS: RecruiterSection[] = [
  "overview", "company", "offers", "applications", "interviews", "settings",
];

const ADMIN_SECTIONS: AdminSection[] = [
  "overview", "users", "companies", "offers", "applications",
  "training", "immigration", "payments", "forfait", "videos", "cms", "audit",
  "automation", "messages", "settings",
];

const ADMIN_LOT_MAP: Record<string, string> = {
  training: "LOT 6 — Formation en italien",
  immigration: "LOT 7 — Dossiers administratifs & immigration",
  payments: "LOT 8 — Paiements & notifications",
};

const TRAINER_SECTIONS: TrainerSection[] = [
  "overview", "courses", "lessons", "learners", "exams", "settings",
];

const AGENT_SECTIONS: AgentSection[] = [
  "overview", "cases", "deadlines", "candidates", "settings",
];

const CANDIDATE_LOT_MAP: Record<string, string> = {
  training: "LOT 6 — Formation en italien",
  exams: "LOT 6 — Formation en italien",
  certificates: "LOT 6 — Formation en italien",
  immigration: "LOT 7 — Dossiers administratifs & immigration",
  messages: "LOT 8 — Notifications & messagerie",
  notifications: "LOT 8 — Notifications & messagerie",
};

/**
 * Candidate dashboard body.
 *
 * Until the formation forfait has been bought AND validated by the
 * administration, the candidate only sees a restricted set of sections
 * (profil, CV, messagerie, notifications, paramètres) plus the dedicated
 * "Forfait" tab — every other module is hidden and any direct access
 * redirects to the Forfait tab.
 */
function CandidateDashboard() {
  const { params } = useSiteRouter();
  const { access, loading } = useCandidateAccess();

  const requested = (params.get("section") as DashboardSection) || "overview";
  const validSection = CANDIDATE_SECTIONS.includes(requested) ? requested : "overview";

  const isUnpaid = !loading && access !== null && !access.hasFormationAccess;
  const section: DashboardSection =
    isUnpaid && !UNPAID_ALLOWED_SECTIONS.includes(validSection)
      ? "forfait"
      : validSection;

  const renderSection = () => {
    switch (section) {
      case "overview":
        return <CandidateOverview />;
      case "profile":
        return <CandidateProfile />;
      case "documents":
        return <CandidateDocuments />;
      case "applications":
        return <CandidateApplications />;
      case "training":
        return (
          <ForfaitGate>
            <CandidateMyTraining />
          </ForfaitGate>
        );
      case "exams":
        return <CandidateExams />;
      case "certificates":
        return <CandidateCertificates />;
      case "immigration":
        return <CandidateImmigration />;
      case "payments":
        return <CandidatePayments />;
      case "messages":
        return <CandidateMessaging />;
      case "notifications":
        return <CandidateNotifications />;
      case "settings":
        return <CandidateSettings />;
      case "forfait":
        return <CandidateForfait />;
      default:
        return <ComingSoonCard lot={CANDIDATE_LOT_MAP[section] ?? "Un lot à venir"} context="votre espace candidat" />;
    }
  };

  // Access status is being fetched — avoid flashing the full navigation.
  if (loading && !access) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand border-t-transparent" />
      </div>
    );
  }

  return <CandidateShell section={section}>{renderSection()}</CandidateShell>;
}

/**
 * Remounts the wrapped back-office section when the user comes back to the
 * tab after being away for a while. Keeps admin data always fresh ("temps
 * réel") for every admin account without disturbing work in progress:
 *  - no remount while a dialog is open (would discard unsaved input);
 *  - only after 15+ seconds of absence (quick app switches are ignored);
 *  - the data of every section is fetched on mount, so a remount = refetch.
 */
function AutoRefreshSection({ children }: { children: React.ReactNode }) {
  const [nonce, setNonce] = React.useState(0);
  const awayAtRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    const REFRESH_AFTER_MS = 15000;
    const refresh = () => {
      const awayAt = awayAtRef.current;
      awayAtRef.current = null;
      if (!awayAt || Date.now() - awayAt < REFRESH_AFTER_MS) return;
      // Never discard unsaved input: skip the refresh while a dialog is open.
      if (document.querySelector('[role="dialog"]')) return;
      setNonce((n) => n + 1);
    };
    const markAway = () => {
      if (awayAtRef.current === null) awayAtRef.current = Date.now();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") markAway();
      else refresh();
    };
    window.addEventListener("blur", markAway);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", markAway);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div key={nonce} className="contents">
      {children}
    </div>
  );
}

export function DashboardPage() {
  const { params, navigate } = useSiteRouter();
  const { user, loading } = useSession();

  React.useEffect(() => {
    if (!loading && !user) {
      navigate("login");
    }
  }, [loading, user, navigate]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  // ── Candidate space (LOT 3) ──────────────────────────────────────────
  if (user.role === "Candidate") {
    return (
      <CandidateAccessProvider>
        <CandidateDashboard />
      </CandidateAccessProvider>
    );
  }

  // ── Recruiter space (LOT 4) ──────────────────────────────────────────
  if (user.role === "Recruiter") {
    // Pending recruiters (company not yet validated) see a waiting screen.
    if (user.status === "Pending") {
      return <RecruiterPendingScreen />;
    }
    if (user.status !== "Active") {
      return (
        <div className="flex min-h-screen items-center justify-center bg-surface px-4">
          <div className="max-w-md text-center">
            <h1 className="text-2xl font-bold text-navy">Compte indisponible</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Votre compte entreprise est actuellement {user.status === "Suspended" ? "suspendu" : "désactivé"}.
              Contactez l'administration COORIZON.
            </p>
          </div>
        </div>
      );
    }

    const section = (params.get("section") as RecruiterSection) || "overview";
    const validSection = RECRUITER_SECTIONS.includes(section) ? section : "overview";

    const renderSection = () => {
      switch (validSection) {
        case "overview":
          return <RecruiterOverview />;
        case "company":
          return <RecruiterCompany />;
        case "offers":
          return <RecruiterOffers />;
        case "applications":
          return <RecruiterApplications />;
        case "interviews":
          return <RecruiterInterviews />;
        case "settings":
          return <RecruiterSettings />;
        default:
          return <RecruiterOverview />;
      }
    };

    return (
      <RecruiterShell section={validSection}>{renderSection()}</RecruiterShell>
    );
  }

  // ── Admin / SuperAdmin space (LOT 5) ──────────────────────────────
  if (user.role === "Admin" || user.role === "SuperAdmin") {
    if (user.status !== "Active") {
      return (
        <div className="flex min-h-screen items-center justify-center bg-surface px-4">
          <div className="max-w-md text-center">
            <h1 className="text-2xl font-bold text-navy">Compte indisponible</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Votre compte administrateur est actuellement {user.status === "Suspended" ? "suspendu" : "désactivé"}.
              Contactez un super administrateur.
            </p>
          </div>
        </div>
      );
    }

    const section = (params.get("section") as AdminSection) || "overview";
    const validSection = ADMIN_SECTIONS.includes(section) ? section : "overview";

    const renderSection = () => {
      switch (validSection) {
        case "overview":
          return <AdminOverview />;
        case "users":
          return <AdminUsers />;
        case "companies":
          return <AdminCompanies />;
        case "offers":
          return <AdminOffers />;
        case "applications":
          return <AdminApplications />;
        case "training":
          return <AdminTraining />;
        case "cms":
          return <AdminCms />;
        case "audit":
          return <AdminAudit />;
        case "automation":
          return <AdminAutomation />;
        case "immigration":
          return <AdminImmigration />;
        case "payments":
          return <AdminPayments />;
        case "forfait":
          return <AdminForfait />;
        case "videos":
          return <AdminVideos />;
        case "messages":
          return <AdminMessaging />;
        case "settings":
          return <AdminSettings />;
        default:
          return <ComingSoonCard lot={ADMIN_LOT_MAP[validSection] ?? "Un lot à venir"} context="le back-office administrateur" />;
      }
    };

    return (
      <AdminShell section={validSection}>
        <AutoRefreshSection>{renderSection()}</AutoRefreshSection>
      </AdminShell>
    );
  }

  // ── Trainer space (LOT 6) ──────────────────────────────────────────
  if (user.role === "Trainer") {
    if (user.status !== "Active") {
      return (
        <div className="flex min-h-screen items-center justify-center bg-surface px-4">
          <div className="max-w-md text-center">
            <h1 className="text-2xl font-bold text-navy">Compte indisponible</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Votre compte formateur est actuellement {user.status === "Suspended" ? "suspendu" : "en attente"}.
              Contactez l'administration COORIZON.
            </p>
          </div>
        </div>
      );
    }

    const section = (params.get("section") as TrainerSection) || "overview";
    const validSection = TRAINER_SECTIONS.includes(section) ? section : "overview";

    const renderSection = () => {
      switch (validSection) {
        case "overview":
          return <TrainerOverview />;
        case "courses":
          return <TrainerCourses />;
        case "lessons":
          return <TrainerLessons />;
        case "learners":
          return <TrainerLearners />;
        case "exams":
          return <TrainerExams />;
        case "settings":
          return <TrainerSettings />;
        default:
          return <TrainerOverview />;
      }
    };

    return (
      <TrainerShell section={validSection}>{renderSection()}</TrainerShell>
    );
  }

  // ── Agent space (LOT 7) ────────────────────────────────────────────
  if (user.role === "RecruitmentAgent" || user.role === "ImmigrationAgent") {
    if (user.status !== "Active") {
      return (
        <div className="flex min-h-screen items-center justify-center bg-surface px-4">
          <div className="max-w-md text-center">
            <h1 className="text-2xl font-bold text-navy">Compte indisponible</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Votre compte agent est actuellement {user.status === "Suspended" ? "suspendu" : "en attente"}.
              Contactez l'administration COORIZON.
            </p>
          </div>
        </div>
      );
    }

    const section = (params.get("section") as AgentSection) || "overview";
    const validSection = AGENT_SECTIONS.includes(section) ? section : "overview";
    const caseId = params.get("case");

    const renderSection = () => {
      switch (validSection) {
        case "overview":
          return <AgentOverview />;
        case "cases":
          return caseId ? <AgentCaseDetail /> : <AgentCases />;
        case "deadlines":
          return <AgentDeadlines />;
        case "candidates":
          return <AgentCandidates />;
        case "settings":
          return <AgentSettings />;
        default:
          return <AgentOverview />;
      }
    };

    return (
      <AgentShell section={validSection}>{renderSection()}</AgentShell>
    );
  }

  // ── Unknown role — placeholder
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-bold text-navy">Espace en préparation</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Votre espace ({user.role}) sera disponible dans un lot à venir.
        </p>
      </div>
    </div>
  );
}
