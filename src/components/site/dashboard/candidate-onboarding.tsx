"use client";

import * as React from "react";
import {
  CheckCircle2,
  Circle,
  FolderOpen,
  GraduationCap,
  PartyPopper,
  User,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useSiteRouter } from "@/lib/site-router";
import { cn } from "@/lib/utils";

/**
 * Candidate onboarding — starts as soon as the inscription payment is
 * validated by the administration (hasFormationAccess = true).
 *
 * Three guided steps:
 *  1. Fill the candidate profile        (profileCompletion >= 80%)
 *  2. Upload the required documents     (no missing required doc type)
 *  3. Start the training                (visited the Formation tab once)
 *
 * Steps 1 & 2 derive from live dashboard stats; step 3 is remembered
 * locally once the candidate opens the Formation tab from here.
 */

interface OnboardingStats {
  profileCompletion: number;
  missingDocs: number;
}

interface OnboardingStep {
  id: string;
  icon: LucideIcon;
  title: string;
  description: string;
  done: boolean;
  ctaLabel: string;
  section: "profile" | "documents" | "training";
}

function trainingVisitedKey(userId: string | undefined): string {
  return `coorizon.onboarding.training.${userId ?? "anon"}`;
}

export function useOnboardingTrainingVisited(userId: string | undefined) {
  const [visited, setVisited] = React.useState(false);

  React.useEffect(() => {
    if (!userId) return;
    try {
      setVisited(window.localStorage.getItem(trainingVisitedKey(userId)) === "1");
    } catch {
      // localStorage unavailable — treat as never visited.
    }
  }, [userId]);

  const markVisited = React.useCallback(() => {
    setVisited(true);
    try {
      window.localStorage.setItem(trainingVisitedKey(userId), "1");
    } catch {
      // best-effort
    }
  }, [userId]);

  return { visited, markVisited };
}

export function CandidateOnboarding({
  stats,
  userId,
}: {
  stats: OnboardingStats;
  userId: string | undefined;
}) {
  const { navigate } = useSiteRouter();
  const { visited, markVisited } = useOnboardingTrainingVisited(userId);

  const profileDone = stats.profileCompletion >= 80;
  const docsDone = stats.missingDocs === 0;
  const trainingDone = visited;

  const steps: OnboardingStep[] = [
    {
      id: "profile",
      icon: User,
      title: "Étape 1 — Remplir le profil candidat",
      description: profileDone
        ? "Votre profil est complété. Parfait !"
        : `Complétez vos informations personnelles et professionnelles (${stats.profileCompletion}% aujourd'hui).`,
      done: profileDone,
      ctaLabel: "Remplir mon profil",
      section: "profile",
    },
    {
      id: "documents",
      icon: FolderOpen,
      title: "Étape 2 — Télécharger les documents",
      description: docsDone
        ? "Tous les documents requis ont été envoyés."
        : `Il vous reste ${stats.missingDocs} document${stats.missingDocs > 1 ? "s" : ""} requis (CV, passeport, diplôme…) à téléverser.`,
      done: docsDone,
      ctaLabel: "Téléverser mes documents",
      section: "documents",
    },
    {
      id: "training",
      icon: GraduationCap,
      title: "Étape 3 — Découvrir votre formation",
      description: trainingDone
        ? "Votre formation italienne vous attend dans l'onglet Formation."
        : "Accédez à votre formation en italien et commencez les leçons.",
      done: trainingDone,
      ctaLabel: "Accéder à la formation",
      section: "training",
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  const progressPct = Math.round((doneCount / steps.length) * 100);
  const nextStep = steps.find((s) => !s.done);
  const allDone = doneCount === steps.length;

  // Onboarding complete: nothing left to show.
  if (allDone) return null;

  return (
    <Card
      aria-label="Parcours d'onboarding"
      className="border-brand/30 bg-gradient-to-br from-brand/5 to-card shadow-sm"
    >
      <CardContent className="p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand"
            >
              <PartyPopper className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-navy">
                Bienvenue dans COORIZON — votre inscription est validée !
              </h2>
              <p className="text-sm text-muted-foreground">
                Terminez ces {steps.length} étapes pour préparer votre mobilité.
              </p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-2xl font-bold text-brand">
              {doneCount}/{steps.length}
            </div>
            <div className="text-xs text-muted-foreground">étapes terminées</div>
          </div>
        </div>

        {/* Progress bar */}
        <div
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progression de l'onboarding"
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-brand/10"
        >
          <div
            className="h-full rounded-full bg-brand transition-all"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Steps */}
        <ul className="mt-5 space-y-3">
          {steps.map((step) => {
            const Icon = step.icon;
            const isNext = nextStep?.id === step.id;
            return (
              <li
                key={step.id}
                className={cn(
                  "flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between",
                  step.done
                    ? "border-brand-green/30 bg-brand-green/5"
                    : isNext
                      ? "border-brand/40 bg-white"
                      : "border-border bg-white/60"
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  {step.done ? (
                    <CheckCircle2
                      aria-hidden
                      className="mt-0.5 h-5 w-5 shrink-0 text-brand-green"
                    />
                  ) : (
                    <Circle
                      aria-hidden
                      className={cn(
                        "mt-0.5 h-5 w-5 shrink-0",
                        isNext ? "text-brand" : "text-muted-foreground"
                      )}
                    />
                  )}
                  <div className="min-w-0">
                    <div
                      className={cn(
                        "text-sm font-semibold",
                        step.done
                          ? "text-brand-green"
                          : "text-navy"
                      )}
                    >
                      {step.title}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {step.description}
                    </div>
                  </div>
                </div>
                {!step.done && (
                  <Button
                    size="sm"
                    variant={isNext ? "default" : "outline"}
                    className={cn("shrink-0", isNext && "bg-brand text-white hover:bg-brand/90")}
                    onClick={() => {
                      if (step.section === "training") markVisited();
                      navigate("dashboard", { section: step.section });
                    }}
                    aria-label={step.ctaLabel}
                  >
                    <Icon className="mr-1.5 h-4 w-4" aria-hidden />
                    {step.ctaLabel}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
