"use client";

import * as React from "react";
import { ArrowRight, Phone, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSiteRouter } from "@/lib/site-router";

export function HeroSection() {
  const { navigate } = useSiteRouter();

  return (
    <section className="relative overflow-hidden">
      {/* Background image — WebP optimisé (246 Ko au lieu de 2,4 Mo) */}
      <img
        src="/coorizon-banner.webp"
        alt="COORIZON — Votre avenir professionnel en Italie"
        width={1920}
        height={805}
        loading="eager"
        fetchPriority="high"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover"
      />
      {/* Dark overlay calque */}
      <div className="absolute inset-0 bg-gradient-to-r from-navy/90 via-navy/75 to-navy/50" />
      <div className="absolute inset-0 bg-gradient-to-t from-navy/70 to-transparent" />

      {/* Content */}
      <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8 lg:py-28">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-medium text-white backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-brand-green" />
            Recrutement · Formation en italien · Accompagnement
          </span>
          <h1 className="mt-6 text-4xl font-extrabold leading-tight tracking-tight text-white text-balance sm:text-5xl lg:text-6xl">
            COORIZON,{" "}
            <span className="bg-gradient-to-r from-brand-green via-brand to-brand-green bg-clip-text text-transparent">
              un parcours de mobilité professionnelle
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-white/90 text-balance">
            COORIZON vous accompagne dans votre projet professionnel en Italie grâce à la formation
            linguistique, à l'insertion professionnelle et à l'accompagnement personnalisé.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button
              size="lg"
              onClick={() => navigate("register-candidate")}
              className="w-full bg-brand hover:bg-brand/90 sm:w-auto"
            >
              Espace candidat
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => navigate("register-recruiter")}
              className="w-full border-white/30 bg-white/5 text-white hover:bg-white/10 hover:text-white sm:w-auto"
            >
              Espace entreprise
            </Button>
          </div>

          {/* Téléphone direct — appelé sans indicatif depuis le Sénégal */}
          <a
            href="tel:710907070"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 shadow-lg transition-transform hover:scale-[1.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:gap-3 sm:px-7"
            aria-label="Infos et inscription — appelez COORIZON au 71 090 70 70"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand/15">
              <Phone className="h-4 w-4 text-brand" />
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-navy/60 sm:text-sm sm:tracking-wide">
              Infos &amp; Inscription
            </span>
            <span aria-hidden="true" className="hidden h-5 w-px bg-navy/25 sm:block" />
            <span className="text-base font-bold text-navy sm:text-lg">71 090 70 70</span>
          </a>
        </div>
      </div>
    </section>
  );
}
