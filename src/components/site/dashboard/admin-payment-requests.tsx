"use client";

import * as React from "react";
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Users,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AdminSectionAlerts,
} from "./admin-section-alerts";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { formatAmount } from "@/lib/format-currency";
import {
  CandidateContactActions,
  MethodBadge,
} from "./inscription-payment-banner";

// ─── Types (shape returned by GET /api/admin/forfait) ──────────────────────

interface RequestUser {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  phone: string | null;
  hasFormationAccess: boolean;
}

interface ForfaitRequest {
  id: string;
  amount: number;
  currency: string;
  description: string;
  status: string;
  provider: string | null;
  phone: string | null;
  /** Appointment chosen by the candidate for a cash payment. */
  scheduledAt: string | null;
  invoiceNumber: string | null;
  paidAt: string | null;
  createdAt: string;
  user: RequestUser;
}

function fullName(user: RequestUser): string {
  const name = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
  return name.length > 0 ? name : user.email;
}

function initials(user: RequestUser): string {
  const fi = user.firstName?.[0] ?? "";
  const li = user.lastName?.[0] ?? "";
  if (fi || li) return (fi + li).toUpperCase();
  return user.email[0]?.toUpperCase() ?? "?";
}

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

// ─── Section ───────────────────────────────────────────────────────────────

/**
 * "Demandes de paiement" section of the Paiements tab: every pending
 * inscription payment request (candidate + chosen Wave / Orange Money method
 * + contact number), with quick actions "Marquer comme payée" and
 * "Contacter le candidat".
 */
export function AdminPaymentRequests({ onChanged }: { onChanged?: () => void }) {
  const { toast } = useToast();
  const [requests, setRequests] = React.useState<ForfaitRequest[] | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [validatingId, setValidatingId] = React.useState<string | null>(null);

  const fetchRequests = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/forfait?status=Pending", {
        credentials: "include",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Échec du chargement des demandes.");
      }
      const data = (await res.json()) as { payments: ForfaitRequest[] };
      setRequests(data.payments ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchRequests();
  }, [fetchRequests]);

  const markAsPaid = async (request: ForfaitRequest) => {
    if (validatingId) return;
    setValidatingId(request.id);
    try {
      const res = await fetch("/api/admin/forfait/validate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: request.id, action: "validate" }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Échec de la validation.");
      }
      toast({
        title: "Paiement confirmé",
        description: `${fullName(request.user)} a payé son inscription (${formatAmount(request.amount, request.currency)}). L'accès complet a été activé et le candidat a été notifié.`,
      });
      setRequests((prev) =>
        prev ? prev.filter((r) => r.id !== request.id) : prev
      );
      onChanged?.();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Erreur",
        description:
          e instanceof Error ? e.message : "Une erreur est survenue.",
      });
    } finally {
      setValidatingId(null);
    }
  };

  const count = requests?.length ?? 0;

  return (
    <Card>
      <CardContent className="p-4 sm:p-6">
        {/* Unread notifications for this section (clears the sidebar badge) */}
        <AdminSectionAlerts section="payments" className="mb-4" />

        {/* Section header */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "flex size-11 shrink-0 items-center justify-center rounded-lg",
                count > 0
                  ? "bg-amber-50 text-amber-600"
                  : "bg-muted text-muted-foreground"
              )}
            >
              <Bell className="size-5" />
            </div>
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
                Demandes de paiement
                {count > 0 ? (
                  <Badge className="border-transparent bg-amber-500 text-white hover:bg-amber-500">
                    {count}
                  </Badge>
                ) : null}
              </h2>
              <p className="text-sm text-muted-foreground">
                Candidats inscrits souhaitant payer leur inscription par Wave,
                Orange Money ou en espèces.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void fetchRequests()}
            aria-label="Rafraîchir les demandes de paiement"
          >
            <RefreshCw className={cn("mr-1.5 size-4", loading && "animate-spin")} />
            Rafraîchir
          </Button>
        </div>

        {/* Content */}
        <div className="mt-4">
          {loading && requests === null ? (
            <div className="space-y-3">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 rounded-lg border p-3">
                  <Skeleton className="size-9 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-56" />
                  </div>
                  <Skeleton className="h-8 w-28" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              {error}
              <Button
                size="sm"
                variant="outline"
                className="ml-3"
                onClick={() => void fetchRequests()}
              >
                Réessayer
              </Button>
            </div>
          ) : count === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              <Users className="size-5" aria-hidden />
              Aucune demande de paiement en attente.
            </div>
          ) : (
            <ul className="space-y-3">
              {requests?.map((request) => (
                <li
                  key={request.id}
                  className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  {/* Identity + method */}
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-navy/10 text-xs font-semibold text-navy">
                      {initials(request.user)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">
                          {fullName(request.user)}
                        </span>
                        <MethodBadge provider={request.provider} />
                      </div>
                      <div className="mt-0.5 truncate text-xs text-muted-foreground">
                        {request.user.email}
                        {request.phone ? ` · ${request.phone}` : " · Téléphone non communiqué"}
                      </div>
                      {request.provider === "cash" && request.scheduledAt ? (
                        <div className="mt-0.5 flex items-center gap-1 text-xs font-medium text-emerald-700">
                          <CalendarClock className="size-3.5" aria-hidden />
                          Rendez-vous souhaité : {formatDateTimeFr(request.scheduledAt)}
                        </div>
                      ) : null}
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        Demande du {formatDateTimeFr(request.createdAt)} —{" "}
                        <strong className="text-ink">
                          {formatAmount(request.amount, request.currency)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex shrink-0 items-center gap-2">
                    <CandidateContactActions
                      email={request.user.email}
                      phone={request.phone ?? request.user.phone}
                      name={fullName(request.user)}
                      amountLabel={formatAmount(request.amount, request.currency)}
                    />
                    <Button
                      size="sm"
                      className="bg-brand-green text-white hover:bg-brand-green/90"
                      onClick={() => void markAsPaid(request)}
                      disabled={validatingId !== null}
                    >
                      {validatingId === request.id ? (
                        <>
                          <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden />
                          Confirmation…
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="mr-1.5 size-4" aria-hidden />
                          Marquer comme payée
                        </>
                      )}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer hint */}
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="size-3.5" aria-hidden />
          « Marquer comme payée » active l&rsquo;accès complet du candidat et lui
          envoie une notification.
        </p>
      </CardContent>
    </Card>
  );
}
