"use client";

import * as React from "react";
import Image from "next/image";
import type { CarouselApi } from "@/components/ui/carousel";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { SectionHeading, SectionShell } from "./section-heading";
import { cn } from "@/lib/utils";

interface PartnerLogo {
  name: string;
  role: string;
  logo: string;
  /** Mise en avant spéciale : affichage sans cadre carré autour du logo. */
  highlight?: boolean;
}

/**
 * Institutional & business partners of COORIZON.
 * Display order: ACA (entreprise porteuse du programme), Unimpresa,
 * Commune de Goudiry, Croix-Rouge, CCJD, CFPAG.
 * Logos are served from /public and harmonised in a single-size slider.
 */
export const partnerLogos: PartnerLogo[] = [
  {
    name: "ACA Sarl",
    role: "Entreprise porteuse du programme Coorizon",
    logo: "/partner-logo-2-hd.jpg",
  },
  {
    name: "Unimpresa Sicilia Sénégal SAS",
    role: "Réseaux d'entreprises italiennes partenaires",
    logo: "/unimpresa-logo.png",
    // Affiché sans cadre carré (demande explicite du client).
    highlight: true,
  },
  {
    name: "Commune de Goudiry",
    role: "Partenaire institutionnel",
    logo: "/partner-logo-goudiry.png",
  },
  {
    name: "Croix-Rouge Sénégalaise",
    role: "Partenaire technique",
    logo: "/partner-logo-3.jpg",
  },
  {
    name: "CCJD — Conseil Consultatif des Jeunes de Dakar",
    role: "Partenaire",
    logo: "/partner-logo-ccjd.png",
  },
  {
    name: "CFPAG Goudiry",
    role: "Centre de formation professionnelle agricole",
    logo: "/partner-logo-5.jpg",
  },
];

const AUTOPLAY_MS = 3500;

/**
 * PartnerLogoSlider — carrousel automatique des logos partenaires.
 * Tous les logos sont harmonisés dans une même boîte (même hauteur,
 * object-contain), défilement continu en boucle, pause au survol.
 */
export function PartnerLogoSlider({ className }: { className?: string }) {
  const [api, setApi] = React.useState<CarouselApi | undefined>();
  const [current, setCurrent] = React.useState(0);
  const [snapCount, setSnapCount] = React.useState(0);
  const [paused, setPaused] = React.useState(false);

  // Défilement automatique — mis en pause au survol ou au toucher.
  React.useEffect(() => {
    if (!api || paused) return;
    const id = setInterval(() => api.scrollNext(), AUTOPLAY_MS);
    return () => clearInterval(id);
  }, [api, paused]);

  // Suivi du slide actif pour les points de navigation.
  React.useEffect(() => {
    if (!api) return;
    const update = () => {
      setCurrent(api.selectedScrollSnap());
      setSnapCount(api.scrollSnapList().length);
    };
    update();
    api.on("select", update);
    api.on("reInit", update);
    return () => {
      api.off("select", update);
      api.off("reInit", update);
    };
  }, [api]);

  return (
    <div
      className={cn("relative", className)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
    >
      <Carousel setApi={setApi} opts={{ loop: true, align: "start" }} className="w-full">
        <CarouselContent>
          {partnerLogos.map((partner) => (
            <CarouselItem
              key={partner.name}
              className="basis-1/2 sm:basis-1/3 lg:basis-1/4"
            >
              <div
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-3 rounded-xl p-5 text-center transition-all hover:-translate-y-0.5",
                  // Unimpresa (highlight) : logo libre, sans cadre ni carte autour.
                  partner.highlight
                    ? ""
                    : "border border-border bg-card shadow-sm hover:shadow-md"
                )}
              >
                {/* Logo harmonisé : même boîte pour tous (hauteur fixe, object-contain).
                    Sans cadre blanc/ring pour l'entrée mise en avant (Unimpresa). */}
                <div
                  className={cn(
                    "flex h-28 w-full items-center justify-center",
                    partner.highlight ? "" : "rounded-lg bg-white p-2 ring-1 ring-border/50"
                  )}
                >
                  <Image
                    src={partner.logo}
                    alt={`Logo ${partner.name}`}
                    width={220}
                    height={112}
                    className="max-h-[104px] w-auto max-w-full object-contain"
                  />
                </div>
                <div>
                  <p
                    className={cn(
                      "text-xs font-semibold leading-snug",
                      partner.highlight ? "text-brand" : "text-navy"
                    )}
                  >
                    {partner.name}
                  </p>
                  <p
                    className={cn(
                      "mt-1 text-[11px] leading-snug",
                      partner.highlight ? "font-medium text-brand/80" : "text-muted-foreground"
                    )}
                  >
                    {partner.role}
                  </p>
                </div>
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious
          className="left-2 h-9 w-9 border-border/60 bg-white/90 shadow-md hover:bg-white"
        />
        <CarouselNext
          className="right-2 h-9 w-9 border-border/60 bg-white/90 shadow-md hover:bg-white"
        />
      </Carousel>

      {/* Points de navigation */}
      {snapCount > 1 && (
        <div
          className="mt-5 flex items-center justify-center gap-2"
          role="tablist"
          aria-label="Slides partenaires"
        >
          {Array.from({ length: snapCount }).map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === current}
              aria-label={`Aller au slide ${i + 1}`}
              onClick={() => api?.scrollTo(i)}
              className={cn(
                "h-2 rounded-full transition-all",
                i === current
                  ? "w-6 bg-brand"
                  : "w-2 bg-muted-foreground/30 hover:bg-muted-foreground/50"
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function PartenariatSection() {
  return (
    <SectionShell className="bg-surface">
      <SectionHeading
        eyebrow="Partenariat"
        title="Ils nous font confiance"
        description="COORIZON s'engage aux côtés d'institutions et d'organisations pour accompagner les talents vers l'Italie."
      />
      <PartnerLogoSlider className="mt-10" />
    </SectionShell>
  );
}
