"use client";

import * as React from "react";
import {
  ArrowRight,
  Quote,
  Star,
  CheckCircle2,
  GraduationCap,
  Briefcase,
  Plane,
  Users,
  ShieldCheck,
  Languages,
  Scale,
  HardHat,
  Award,
  Video,
  BookOpen,
  School,
  Compass,
  ClipboardList,
  Brain,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { SectionHeading, SectionShell } from "./section-heading";
import { JobOfferCard } from "../job-offer-card";
import { useSiteRouter } from "@/lib/site-router";
import { cn } from "@/lib/utils";
import {
  stats,
  sectors,
  jobOffers,
  courses,
  testimonials,
  partners,
  journeySteps,
  faqItems,
} from "@/lib/site-data";

export function StatsBand() {
  const features = [
    { icon: Languages, bg: "bg-gradient-to-br from-green-500 to-green-700", title: "Langue italienne", desc: "Apprentissage et préparation linguistique" },
    { icon: Scale, bg: "bg-gradient-to-br from-blue-500 to-blue-700", title: "Éducation civique", desc: "Comprendre vos droits et vos devoirs" },
    { icon: HardHat, bg: "bg-gradient-to-br from-amber-500 to-orange-600", title: "Sécurité au travail", desc: "Travailler en toute sécurité" },
    { icon: Award, bg: "bg-gradient-to-br from-purple-500 to-purple-700", title: "Certification des compétences", desc: "Valorisez votre savoir-faire" },
    { icon: Video, bg: "bg-gradient-to-br from-red-500 to-rose-700", title: "Enseignement en visioconférence", desc: "par nos universités partenaires italiennes" },
  ];

  return (
    <div className="border-b border-border bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {features.map((f, i) => (
            <div key={i} className="flex flex-col items-start gap-3 rounded-xl border border-border bg-card p-5 transition-all hover:-translate-y-0.5 hover:shadow-lg">
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white shadow-md ${f.bg}`}>
                <f.icon className="h-6 w-6" strokeWidth={2.2} />
              </div>
              <div>
                <div className="text-sm font-semibold text-navy">{f.title}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">{f.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SectorsSection() {
  // Fond coloré par secteur (cohérence visuelle avec la palette du logo)
  const sectorStyles: Record<string, string> = {
    "hotellerie-restauration": "from-brand to-emerald-600",
    "agriculture": "from-lime-600 to-green-700",
    "btp": "from-amber-500 to-orange-600",
    "sante": "from-rose-500 to-red-600",
    "industrie": "from-slate-600 to-slate-800",
    "logistique": "from-teal-500 to-teal-700",
    "tech": "from-violet-500 to-purple-700",
    "commerce": "from-yellow-500 to-amber-600",
  };

  return (
    <SectionShell>
      <SectionHeading
        eyebrow="Secteurs qui recrutent"
        title="Des opportunités dans tous les secteurs porteurs"
        description="COORIZON collabore avec des entreprises italiennes de toutes tailles, des exploitations agricoles aux groupes industriels, en passant par l'hôtellerie et la santé."
      />

      {/* KPI — Candidats accompagnés */}
      <div className="mt-8">
        <div className="flex items-center justify-center gap-5 rounded-2xl bg-brand px-6 py-6 text-white shadow-lg sm:gap-8 sm:px-10">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
            <Users className="h-7 w-7" />
          </div>
          <div className="text-center sm:text-left">
            <div className="text-4xl font-extrabold tracking-tight sm:text-5xl">1200</div>
            <div className="mt-1 text-sm font-medium opacity-95 sm:text-base">Candidats accompagnés</div>
          </div>
        </div>
      </div>

      {/* Sector cards — fonds colorés, sans lien cliquable */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {sectors.map((sector) => (
          <div
            key={sector.slug}
            className={cn(
              "bg-gradient-to-br p-5 text-white shadow-md transition-all hover:-translate-y-1 hover:shadow-xl",
              sectorStyles[sector.slug] ?? "from-brand to-brand-green"
            )}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/20 backdrop-blur">
              <sector.icon className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-semibold">{sector.name}</h3>
            <p className="mt-1.5 line-clamp-2 text-sm text-white/85">{sector.description}</p>
          </div>
        ))}
      </div>
    </SectionShell>
  );
}

export function LatestOffersSection() {
  const { navigate } = useSiteRouter();
  return (
    <section className="relative overflow-hidden">
      {/* Image de fond */}
      <img
        src="/coorizon-banner.webp"
        alt="COORIZON — Votre avenir professionnel en Italie"
        width={1920}
        height={805}
        loading="lazy"
        decoding="async"
        className="h-[400px] w-full object-cover sm:h-[500px]"
      />
      {/* Calque overlay */}
      <div className="absolute inset-0 bg-gradient-to-r from-navy/90 via-navy/70 to-navy/40" />
      <div className="absolute inset-0 bg-gradient-to-t from-navy/60 to-transparent" />

      {/* Contenu par-dessus */}
      <div className="absolute inset-0 flex items-center">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl text-white">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider backdrop-blur">
              <Briefcase className="h-3.5 w-3.5" />
              Offres d'emploi en Italie
            </span>
            <h2 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-balance sm:text-4xl lg:text-5xl">
              Apprenez l'italien, trouvez votre opportunité professionnelle et construisez votre avenir en Italie.
            </h2>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-200 sm:text-lg text-balance">
              Nous vous accompagnons de la formation linguistique jusqu'à la recherche d'un emploi.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button
                size="lg"
                onClick={() => navigate("jobs")}
                className="bg-brand hover:bg-brand/90"
              >
                Voir les offres
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => navigate("register-candidate")}
                className="border-white/30 bg-white/5 text-white hover:bg-white/10 hover:text-white"
              >
                Je suis candidat
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function TrainingSection() {
  const { navigate } = useSiteRouter();
  return (
    <SectionShell>
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <SectionHeading
          align="left"
          eyebrow="Formation en italien"
          title="Apprenez l'italien, niveau par niveau"
          description="Du niveau A1 au niveau C2, suivez des parcours structurés avec vidéos, exercices, examens et attestations certifiées."
          className="max-w-xl"
        />
        <Button variant="outline" onClick={() => navigate("training")} className="shrink-0">
          Découvrir les formations
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
      <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {courses.map((course) => (
          <Card key={course.id} className="group overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-lg">
            <div className={`${course.color} relative h-24 px-5 py-4 text-white`}>
              <div className="flex items-center justify-between">
                <span className="text-3xl font-extrabold">{course.levelLabel}</span>
                <GraduationCap className="h-6 w-6 opacity-80" />
              </div>
              <div className="mt-1 text-xs font-medium opacity-90">{course.subtitle}</div>
            </div>
            <CardContent className="p-5">
              <h3 className="font-semibold text-navy">{course.title}</h3>
              <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{course.description}</p>
              <div className="mt-4 flex items-center justify-end text-xs text-muted-foreground">
                <span>{course.lessons} leçons</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </SectionShell>
  );
}

export function JourneySection() {
  return (
    <SectionShell className="bg-navy text-white">
      <SectionHeading
        eyebrow="Le parcours candidat"
        title={<span className="text-white">de l'inscription au départ en Italie</span>}
        description={
          <span className="text-slate-300">
            Apprenez l'italien, trouvez votre opportunité professionnelle et construisez votre avenir en Italie.
            Nous vous accompagnons de la formation linguistique jusqu'à la recherche d'un emploi.
          </span>
        }
      />
      <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {journeySteps.map((step) => (
          <div
            key={step.step}
            className="relative rounded-xl border border-white/10 bg-white/5 p-6 backdrop-blur transition-colors hover:border-brand-green/40 hover:bg-white/10"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-brand-green/20 text-brand-green">
                <step.icon className="h-5 w-5" />
              </div>
              <span className="text-4xl font-extrabold text-white/10">{String(step.step).padStart(2, "0")}</span>
            </div>
            <h3 className="mt-4 font-semibold text-white">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{step.description}</p>
          </div>
        ))}
      </div>
    </SectionShell>
  );
}

export function PlusCoorizonSection() {
  const { navigate } = useSiteRouter();

  const pillars = [
    { icon: BookOpen, label: "Ressources" },
    { icon: School, label: "Espaces d'apprentissage" },
    { icon: Brain, label: "Soft Skills Center" },
    { icon: Compass, label: "Conseil et orientation" },
    { icon: ClipboardList, label: "Démarches administratives" },
  ];

  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-navy via-navy to-emerald-900" aria-hidden="true" />
      <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-3 rounded-full border border-white/20 bg-white/10 px-8 py-4 text-3xl font-bold text-white backdrop-blur sm:px-12 sm:py-5 sm:text-5xl lg:text-6xl">
            <Sparkles className="h-8 w-8 text-gold sm:h-10 sm:w-10" />
            Bien plus qu'un recrutement
          </span>
          <h2 className="mt-5 text-lg font-bold tracking-tight text-white text-balance sm:text-xl">
            COORIZON est un accompagnement global
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-200 text-balance sm:text-lg">
            Ressources, espaces d'apprentissage, Soft Skills Center, conseil personnalisé et démarches
            administratives : tout ce qu'il faut pour réussir votre mobilité professionnelle.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {pillars.map((p) => (
              <span
                key={p.label}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-medium text-white backdrop-blur sm:text-sm"
              >
                <p.icon className="h-4 w-4 text-brand-green" />
                {p.label}
              </span>
            ))}
          </div>
          <Button
            size="lg"
            onClick={() => navigate("plus-coorizon")}
            className="mt-8 bg-brand hover:bg-brand/90"
          >
            Découvrir Espace COORIZON
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </div>
    </section>
  );
}

export function PartnersSection() {
  const { navigate } = useSiteRouter();
  return (
    <SectionShell>
      <SectionHeading
        eyebrow="Ils recrutent avec COORIZON"
        title="Nos entreprises partenaires"
        description="Des entreprises italiennes vérifiées et validées par notre administration, qui recrutent régulièrement des talents sénégalais."
      />
      <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {partners.map((p) => (
          <Card key={p.name} className="transition-all hover:border-brand/40 hover:shadow-md">
            <CardContent className="p-5">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-navy/5 text-navy">
                <Briefcase className="h-6 w-6" />
              </div>
              <h3 className="mt-4 font-semibold text-navy">{p.name}</h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge variant="secondary" className="font-normal">{p.sector}</Badge>
                <Badge variant="outline" className="font-normal">{p.location}</Badge>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">{p.size}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="mt-10 text-center">
        <Button variant="outline" onClick={() => navigate("partners")}>
          Voir toutes les entreprises
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </SectionShell>
  );
}

export function TestimonialsSection() {
  return (
    <SectionShell className="bg-surface">
      <SectionHeading
        eyebrow="Témoignages"
        title="Ils ont réussi leur projet avec COORIZON"
        description="Des candidats qui préparent leur projet professionnel en Italie avec COORIZON."
      />
      <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
        {testimonials.map((t) => (
          <Card key={t.id} className="flex h-full flex-col">
            <CardContent className="flex flex-1 flex-col p-6">
              <Quote className="h-7 w-7 text-brand/30" />
              <p className="mt-3 flex-1 text-sm leading-relaxed text-foreground">"{t.quote}"</p>
              <div className="mt-5 flex items-center gap-3 border-t border-border pt-4">
                <Avatar className="h-10 w-10 border border-border">
                  <AvatarFallback className="bg-brand/10 text-brand">{t.initials}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-navy">{t.name}</div>
                  <div className="truncate text-xs text-muted-foreground">{t.role} · {t.location}</div>
                </div>
                <div className="ml-auto flex">
                  {Array.from({ length: t.rating }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </SectionShell>
  );
}

export function FaqPreviewSection() {
  const { navigate } = useSiteRouter();
  return (
    <SectionShell>
      <SectionHeading
        eyebrow="FAQ"
        title="Questions fréquentes"
        description="Les réponses aux questions les plus posées par les candidats et les entreprises."
      />
      <div className="mx-auto mt-10 max-w-3xl">
        <Accordion type="single" collapsible className="rounded-xl border border-border bg-card px-4">
          {faqItems.slice(0, 5).map((item, i) => (
            <AccordionItem key={i} value={`item-${i}`} className="border-b last:border-b-0">
              <AccordionTrigger className="text-left text-sm font-medium hover:no-underline">
                {item.question}
              </AccordionTrigger>
              <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                {item.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        <div className="mt-6 text-center">
          <Button variant="outline" onClick={() => navigate("faq")}>
            Voir toutes les questions
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </div>
    </SectionShell>
  );
}

export function FinalCtaSection() {
  const { navigate } = useSiteRouter();
  return (
    <section className="relative overflow-hidden bg-brand">
      <div className="absolute inset-0 bg-grid opacity-20" aria-hidden="true" />
      <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-2">
          <div className="text-white">
            <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">
              Prêt à démarrer votre projet professionnel en Italie ?
            </h2>
            <p className="mt-4 max-w-xl text-slate-100 text-balance">
              Créez votre compte gratuitement, complétez votre profil et accédez aux offres, formations et
              accompagnement COORIZON.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button size="lg" variant="secondary" onClick={() => navigate("register-candidate")} className="bg-white text-navy hover:bg-slate-100">
                Créer mon compte candidat
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => navigate("register-recruiter")}
                className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white"
              >
                Espace entreprise
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CtaFeature icon={Users} title="Accompagnement humain" desc="Un agent dédié pour votre dossier." />
            <CtaFeature icon={GraduationCap} title="Formation incluse" desc="Italien A1 à C2, examens & attestations." />
            <CtaFeature icon={ShieldCheck} title="Entreprises vérifiées" desc="Chaque entreprise est validée." />
            <CtaFeature icon={Plane} title="Suivi complet" desc="Du profil au départ en Italie." />
          </div>
        </div>
      </div>
    </section>
  );
}

function CtaFeature({ icon: Icon, title, desc }: { icon: React.ElementType; title: string; desc: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white">
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <div className="text-sm font-semibold text-white">{title}</div>
        <div className="text-xs text-slate-100">{desc}</div>
      </div>
    </div>
  );
}
