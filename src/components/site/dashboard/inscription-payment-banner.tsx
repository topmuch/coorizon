"use client";

import * as React from "react";
import { fr } from "date-fns/locale";
import {
  BadgeCheck,
  Banknote,
  CalendarClock,
  CalendarIcon,
  Check,
  Clock,
  Loader2,
  Mail,
  MessageCircle,
  Pencil,
  Sparkles,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatAmount } from "@/lib/format-currency";
import { useSession } from "@/lib/auth/session-provider";
import {
  useCandidateAccess,
  type BuyForfaitInput,
} from "@/lib/candidate-access";
import { useToast } from "@/hooks/use-toast";

// ─── Payment method metadata ───────────────────────────────────────────────

type PaymentMethod = "wave" | "orange-money" | "cash";

const METHOD_LABELS: Record<PaymentMethod, string> = {
  wave: "Wave",
  "orange-money": "Orange Money",
  cash: "Espèces",
};

function methodLabel(provider: string | null | undefined): string {
  if (provider === "wave") return "Wave";
  if (provider === "orange-money") return "Orange Money";
  if (provider === "cash") return "Espèces";
  return "—";
}

/** Wave brand mark: blue rounded square + white wave. */
function WaveMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#12D0FF] shadow-sm",
        className
      )}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
        <path
          d="M3 13.2c1.7 0 2.4-3.7 4.2-3.7s2.3 5.8 4.3 5.8 2.6-7.3 4.6-7.3S18.9 11 21 11"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/** Orange Money brand mark: orange rounded square + white monogram. */
function OrangeMoneyMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FF7900] shadow-sm",
        className
      )}
    >
      <span className="text-[13px] font-extrabold tracking-tight text-white">
        OM
      </span>
    </span>
  );
}

/** Cash brand mark: emerald rounded square + banknote icon. */
function CashMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 shadow-sm",
        className
      )}
    >
      <Banknote className="h-5 w-5 text-white" />
    </span>
  );
}

function MethodMark({ method }: { method: PaymentMethod }) {
  if (method === "wave") return <WaveMark />;
  if (method === "orange-money") return <OrangeMoneyMark />;
  return <CashMark />;
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function formatDateFr(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** "lundi 3 février 2026 à 10:30" from a Date. */
function formatAppointmentFr(date: Date): string {
  return (
    `${date.toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    })} à ${date.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    })}`
  );
}

/** Loose Senegalese phone validation (7–20 digits). */
function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 20;
}

/** Loose Senegalese phone normalisation for the WhatsApp link (digits only). */
function waDigits(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 7 ? digits : null;
}

/** Appointment slots: 08:00 → 17:30, every 30 minutes. */
const TIME_SLOTS: string[] = (() => {
  const slots: string[] = [];
  for (let h = 8; h <= 17; h++) {
    slots.push(`${String(h).padStart(2, "0")}:00`);
    slots.push(`${String(h).padStart(2, "0")}:30`);
  }
  return slots;
})();

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// ─── Payment method dialog (shared by the banner and the Forfait tab) ──────

export interface PaymentMethodDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pre-selected method (edit mode) or null (initial choice). */
  initialMethod?: PaymentMethod | null;
  initialPhone?: string | null;
  amountLabel: string;
  firstName?: string | null;
  /** Submits the request; resolves when the backend has responded. */
  onSubmit: (input: BuyForfaitInput) => Promise<{ ok: boolean; error?: string }>;
  /** Called after a successful submission (toast, refresh…). */
  onSubmitted?: () => void;
}

export function PaymentMethodDialog({
  open,
  onOpenChange,
  initialMethod,
  initialPhone,
  amountLabel,
  firstName,
  onSubmit,
  onSubmitted,
}: PaymentMethodDialogProps) {
  const [method, setMethod] = React.useState<PaymentMethod | null>(
    initialMethod ?? null
  );
  const [phone, setPhone] = React.useState(initialPhone ?? "");
  const [phoneTouched, setPhoneTouched] = React.useState(false);
  const [scheduledDate, setScheduledDate] = React.useState<Date | undefined>(
    undefined
  );
  const [scheduledTime, setScheduledTime] = React.useState<string>("");
  const [submitting, setSubmitting] = React.useState(false);
  /** Payload of the successful submission, for the success screen. */
  const [done, setDone] = React.useState<{
    method: PaymentMethod;
    appointment: Date | null;
  } | null>(null);

  // Reset the form each time the dialog OPENS. Deliberately not re-run when
  // initialMethod/initialPhone change while open (e.g. the underlying banner
  // state switches from "welcome" to "pending" right after a successful
  // submit) — the success screen must stay visible until the user closes.
  // The ref-sync effect is declared FIRST so the reset effect below always
  // reads the latest initial values on the same commit.
  const initialRef = React.useRef({ initialMethod, initialPhone });
  React.useEffect(() => {
    initialRef.current = { initialMethod, initialPhone };
  }, [initialMethod, initialPhone]);
  React.useEffect(() => {
    if (open) {
      const initial = initialRef.current;
      setMethod(initial.initialMethod ?? null);
      setPhone(initial.initialPhone ?? "");
      setPhoneTouched(false);
      setScheduledDate(undefined);
      setScheduledTime("");
      setDone(null);
      setSubmitting(false);
    }
  }, [open]);

  const phoneRequired = method !== null && method !== "cash";
  const phoneValid = isValidPhone(phone);
  const phoneError =
    phoneRequired && phoneTouched && !phoneValid
      ? "Votre numéro de téléphone est obligatoire (7 à 20 chiffres)."
      : null;

  const appointmentReady =
    method === "cash" &&
    scheduledDate !== undefined &&
    /^\d{2}:\d{2}$/.test(scheduledTime);

  const canConfirm =
    method !== null &&
    !submitting &&
    (method === "cash" ? appointmentReady : phoneValid);

  const confirm = async () => {
    if (!method || submitting || !canConfirm) return;
    setSubmitting(true);
    let input: BuyForfaitInput;
    if (method === "cash") {
      const [h, m] = scheduledTime.split(":").map(Number);
      const appointment = new Date(scheduledDate!);
      appointment.setHours(h, m, 0, 0);
      input = {
        method,
        phone: phone.trim() || undefined,
        scheduledAt: appointment.toISOString(),
      };
      const result = await onSubmit(input);
      setSubmitting(false);
      if (result.ok) {
        setDone({ method, appointment });
        onSubmitted?.();
      }
    } else {
      input = { method, phone: phone.trim() };
      const result = await onSubmit(input);
      setSubmitting(false);
      if (result.ok) {
        setDone({ method, appointment: null });
        onSubmitted?.();
      }
    }
  };

  const methodCards: Array<{
    value: PaymentMethod;
    title: string;
    description: string;
    full?: boolean;
  }> = [
    {
      value: "wave",
      title: "Payer avec Wave",
      description: "Paiement mobile par application Wave",
    },
    {
      value: "orange-money",
      title: "Payer avec Orange Money",
      description: "Paiement mobile par compte Orange Money",
    },
    {
      value: "cash",
      title: "Paiement par espèces",
      description:
        "Venez régler au bureau — choisissez votre date et votre heure de rendez-vous",
      full: true,
    },
  ];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Block closing while the request is being submitted.
        if (submitting) return;
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {done ? (
          /* ─── Success screen (validated text C, incl. cash variant) ─── */
          <>
            <DialogHeader>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-green/10 text-brand-green">
                <BadgeCheck className="h-6 w-6" aria-hidden />
              </div>
              <DialogTitle className="text-center text-xl text-navy dark:text-foreground">
                Votre demande a bien été envoyée !
              </DialogTitle>
              <DialogDescription className="text-center">
                Merci{firstName ? ` ${firstName}` : ""}.{" "}
                {done.method === "cash" ? (
                  <>
                    Votre demande de paiement en <strong>espèces</strong> a été
                    transmise à notre équipe.
                    {done.appointment ? (
                      <>
                        <br />
                        Rendez-vous souhaité&nbsp;:{" "}
                        <strong>{formatAppointmentFr(done.appointment)}</strong>.
                      </>
                    ) : null}
                    <br />
                    Un administrateur vous contactera très prochainement pour
                    confirmer le rendez-vous et finaliser le paiement de{" "}
                    <strong>{amountLabel}</strong>.
                  </>
                ) : (
                  <>
                    Votre demande de paiement par{" "}
                    <strong>{METHOD_LABELS[done.method]}</strong> a été
                    transmise à notre équipe.
                    <br />
                    Un administrateur vous contactera très prochainement pour
                    finaliser le paiement de <strong>{amountLabel}</strong>.
                  </>
                )}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="sm:justify-center">
              <Button onClick={() => onOpenChange(false)}>Fermer</Button>
            </DialogFooter>
          </>
        ) : (
          /* ─── Choice screen (validated text B + cash option) ────────── */
          <>
            <DialogHeader>
              <DialogTitle className="text-xl text-navy dark:text-foreground">
                Comment souhaitez-vous payer votre inscription&nbsp;?
              </DialogTitle>
              <DialogDescription>
                Choisissez votre moyen de paiement parmi les options
                ci-dessous. Un administrateur vous contactera ensuite pour vous
                guider. Montant&nbsp;: <strong>{amountLabel}</strong>.
              </DialogDescription>
            </DialogHeader>

            <div
              role="radiogroup"
              aria-label="Moyen de paiement"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              {methodCards.map((card) => {
                const selected = method === card.value;
                return (
                  <button
                    key={card.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setMethod(card.value);
                      setPhoneTouched(false);
                    }}
                    className={cn(
                      "relative flex items-center gap-3 rounded-xl border bg-surface p-4 text-left transition-all",
                      "hover:border-brand/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                      selected && "border-brand ring-2 ring-brand/30",
                      card.full && "sm:col-span-2"
                    )}
                  >
                    <MethodMark method={card.value} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-navy dark:text-foreground">
                        {card.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {card.description}
                      </span>
                    </span>
                    <span
                      aria-hidden
                      className={cn(
                        "absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full border transition-colors",
                        selected
                          ? "border-brand bg-brand text-white"
                          : "border-border bg-transparent text-transparent"
                      )}
                    >
                      <Check className="h-3 w-3" />
                    </span>
                  </button>
                );
              })}
            </div>

            {/* ─── Cash appointment: calendar + time slots ──────────────── */}
            {method === "cash" ? (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                <div className="flex items-center gap-2">
                  <CalendarIcon
                    className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300"
                    aria-hidden
                  />
                  <p className="text-sm font-semibold text-navy dark:text-foreground">
                    Choisissez la date et l&rsquo;heure de votre rendez-vous
                  </p>
                </div>
                <div className="flex justify-center rounded-lg border bg-background p-2">
                  <Calendar
                    mode="single"
                    selected={scheduledDate}
                    onSelect={(d) => {
                      setScheduledDate(d);
                      // Reset the time when the date changes.
                      setScheduledTime("");
                    }}
                    disabled={{ before: startOfToday() }}
                    locale={fr}
                    className="text-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="appointment-time">Heure souhaitée</Label>
                  <Select
                    value={scheduledTime}
                    onValueChange={setScheduledTime}
                    disabled={!scheduledDate}
                  >
                    <SelectTrigger id="appointment-time" className="w-full">
                      <SelectValue
                        placeholder={
                          scheduledDate
                            ? "Choisissez un horaire"
                            : "Choisissez d'abord une date"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent className="max-h-60">
                      {TIME_SLOTS.map((slot) => (
                        <SelectItem key={slot} value={slot}>
                          {slot}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!appointmentReady && scheduledDate ? (
                    <p className="text-xs text-amber-700 dark:text-amber-400">
                      L&rsquo;heure du rendez-vous est obligatoire.
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* ─── Phone number ─────────────────────────────────────────── */}
            <div className="space-y-1.5">
              <Label htmlFor="payment-phone">
                {method === "cash"
                  ? "Votre numéro de téléphone (facultatif)"
                  : "Votre numéro de téléphone (Wave / Orange Money) *"}
              </Label>
              <Input
                id="payment-phone"
                type="tel"
                inputMode="tel"
                required={phoneRequired}
                aria-required={phoneRequired}
                aria-invalid={Boolean(phoneError)}
                placeholder="ex. +221 77 123 45 67"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onBlur={() => setPhoneTouched(true)}
                className={cn(phoneError && "border-destructive")}
              />
              {phoneError ? (
                <p className="text-xs font-medium text-destructive">
                  {phoneError}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {method === "cash"
                    ? "Facultatif — il permet à l'administrateur de vous joindre pour confirmer le rendez-vous."
                    : "Obligatoire — il permet à l'administrateur de vous joindre et d'envoyer la demande de paiement au bon numéro."}
                </p>
              )}
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
              >
                Annuler
              </Button>
              <Button
                className="bg-brand hover:bg-brand/90"
                onClick={() => void confirm()}
                disabled={!canConfirm}
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                    Envoi en cours…
                  </>
                ) : (
                  "Confirmer mon choix"
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Dashboard banner ──────────────────────────────────────────────────────

/**
 * Inscription payment banner shown at the top of the candidate dashboard:
 *  - welcome banner + "Commencer" (opens the Wave / Orange Money / cash
 *    dialog) while no request has been sent and the forfait is not paid;
 *  - "En cours de validation" banner with "Modifier mon moyen de paiement"
 *    while a request is pending;
 *  - nothing once the forfait is paid.
 */
export function InscriptionPaymentBanner() {
  const { access, loading, buyForfait } = useCandidateAccess();
  const { user } = useSession();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = React.useState(false);

  // NOTE: `loading` is deliberately NOT part of this guard — refresh() keeps
  // the previous `access` value, so unmounting on `loading` would destroy the
  // open dialog (and its success screen) right after a successful submit.
  if (!access || access.hasFormationAccess) return null;

  const amountLabel = formatAmount(access.forfait.amount, access.forfait.currency);
  const pending = access.pendingRequest;

  const handleSubmit = async (input: BuyForfaitInput) => {
    const result = await buyForfait(input);
    if (result.ok) {
      toast({
        title: "Demande envoyée",
        description:
          "Votre demande de paiement a été transmise à l'administration COORIZON.",
      });
    }
    return result;
  };

  // Single dialog instance for both banner states, so it never remounts when
  // the banner switches from "welcome" to "pending" after a successful submit.
  const initialMethod =
    pending &&
    (pending.provider === "wave" ||
      pending.provider === "orange-money" ||
      pending.provider === "cash")
      ? (pending.provider as PaymentMethod)
      : null;

  /** Pending cash appointment (or null for Wave / Orange Money requests). */
  const pendingAppointment = pending?.scheduledAt
    ? new Date(pending.scheduledAt)
    : null;

  // ─── Banner markup (validated texts A + D, incl. cash variant) ──────────
  const banner = pending ? (
    <section
      aria-label="Inscription en cours de validation"
      className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-amber-500/30 dark:bg-amber-500/10"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-500/20"
        >
          <CalendarClock className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <div className="text-lg font-bold leading-tight text-navy dark:text-foreground">
            Inscription en cours de validation
          </div>
          <p className="mt-0.5 text-sm text-amber-800 dark:text-amber-200">
            {pending.provider === "cash" ? (
              <>
                Votre demande de paiement en <strong>espèces</strong>
                {pendingAppointment ? (
                  <>
                    {" "}
                    (rendez-vous souhaité&nbsp;:{" "}
                    <strong>{formatAppointmentFr(pendingAppointment)}</strong>)
                  </>
                ) : null}{" "}
                a été reçue le {formatDateFr(pending.createdAt)}. Un
                administrateur vous contactera sous peu pour confirmer le
                rendez-vous et finaliser le règlement de{" "}
                <strong>{amountLabel}</strong>.
              </>
            ) : (
              <>
                Votre demande de paiement (
                <strong>{methodLabel(pending.provider)}</strong>) a été reçue le{" "}
                {formatDateFr(pending.createdAt)}. Un administrateur vous
                contactera sous peu pour finaliser le règlement de{" "}
                <strong>{amountLabel}</strong>.
              </>
            )}
          </p>
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="shrink-0 border-amber-400 bg-white/70 text-amber-900 hover:bg-white dark:bg-transparent dark:text-amber-200"
        onClick={() => setDialogOpen(true)}
      >
        <Pencil className="mr-2 h-4 w-4" aria-hidden />
        Modifier mon moyen de paiement
      </Button>
    </section>
  ) : (
    <section
      aria-label="Valider votre inscription"
      className="relative flex flex-col gap-3 overflow-hidden rounded-xl border border-brand bg-gradient-to-br from-brand to-brand/80 p-5 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <Sparkles
        aria-hidden
        className="absolute -right-4 -top-4 h-24 w-24 text-white/10"
      />
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/20"
        >
          <Wallet className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <div className="text-lg font-bold leading-tight sm:text-xl">
            Bienvenue sur Coorizon&nbsp;!
          </div>
          <p className="mt-0.5 max-w-2xl text-sm text-white/90">
            Pour valider votre inscription, réglez les{" "}
            <strong>{amountLabel}</strong> de frais — cliquez sur le bouton
            «&nbsp;Commencer&nbsp;», un administrateur vous contactera pour le
            paiement.
          </p>
        </div>
      </div>
      <Button
        size="lg"
        className="shrink-0 bg-white text-brand shadow-md hover:bg-white/90"
        onClick={() => setDialogOpen(true)}
      >
        Commencer
      </Button>
    </section>
  );

  return (
    <>
      {banner}
      <PaymentMethodDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initialMethod={initialMethod}
        initialPhone={pending?.phone ?? null}
        amountLabel={amountLabel}
        firstName={user?.firstName ?? null}
        onSubmit={handleSubmit}
      />
    </>
  );
}

// ─── Admin helper components (used by the Paiements tab) ───────────────────

export function MethodBadge({ provider }: { provider: string | null | undefined }) {
  const label = methodLabel(provider);
  if (provider === "wave") {
    return (
      <Badge className="gap-1.5 border-transparent bg-[#12D0FF]/15 text-[#0287C7] hover:bg-[#12D0FF]/25">
        <WaveMark className="h-5 w-5 rounded-md" />
        {label}
      </Badge>
    );
  }
  if (provider === "orange-money") {
    return (
      <Badge className="gap-1.5 border-transparent bg-[#FF7900]/15 text-[#C25E00] hover:bg-[#FF7900]/25">
        <OrangeMoneyMark className="h-5 w-5 rounded-md" />
        {label}
      </Badge>
    );
  }
  if (provider === "cash") {
    return (
      <Badge className="gap-1.5 border-transparent bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600/25">
        <CashMark className="h-5 w-5 rounded-md" />
        {label}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-muted-foreground">
      Non précisé
    </Badge>
  );
}

/** "Contacter le candidat" actions: email + WhatsApp links (if phone given). */
export function CandidateContactActions({
  email,
  phone,
  name,
  amountLabel,
}: {
  email: string;
  phone: string | null | undefined;
  name: string;
  amountLabel: string;
}) {
  const subject = `COORIZON — Votre paiement d'inscription (${amountLabel})`;
  const body = `Bonjour ${name},\n\nNous avons bien reçu votre demande de paiement d'inscription (${amountLabel}).\nUn administrateur COORIZON vous contacte pour finaliser votre paiement.\n\nCordialement,\nL'équipe COORIZON`;
  const wa = waDigits(phone);

  return (
    <div className="flex items-center gap-1">
      <Button asChild size="sm" variant="ghost" className="h-8 px-2 text-xs">
        <a
          href={`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
          aria-label={`Contacter ${name} par email`}
        >
          <Mail className="mr-1 h-3.5 w-3.5" />
          Email
        </a>
      </Button>
      {wa ? (
        <Button asChild size="sm" variant="ghost" className="h-8 px-2 text-xs">
          <a
            href={`https://wa.me/${wa}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Contacter ${name} sur WhatsApp`}
          >
            <MessageCircle className="mr-1 h-3.5 w-3.5" />
            WhatsApp
          </a>
        </Button>
      ) : null}
    </div>
  );
}
