"use client";

import * as React from "react";
import Link from "next/link";
import { Menu, ChevronDown, Briefcase, Plane, Building2, CircleHelp, Mail, LogOut, LayoutDashboard, Sparkles, Phone } from "lucide-react";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetClose } from "@/components/ui/sheet";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  navigationMenuTriggerStyle,
} from "@/components/ui/navigation-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useSiteRouter, type SiteRoute } from "@/lib/site-router";
import { useSession } from "@/lib/auth/session-provider";
import { ROLE_LABELS } from "@/lib/permissions";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  route: SiteRoute;
  icon: React.ElementType;
  description?: string;
}

const mainNav: NavItem[] = [
  { label: "Travailler en Italie", route: "work-in-italy", icon: Plane, description: "Tout savoir sur l'emploi et la mobilité en Italie." },
  { label: "Espace coorizon", route: "plus-coorizon", icon: Sparkles, description: "Ressources, apprentissage, Soft Skills, conseil et démarches." },
  { label: "Comment ça marche", route: "how-it-works", icon: CircleHelp, description: "Le parcours candidat étape par étape." },
  { label: "Contact", route: "contact", icon: Mail, description: "Écrivez à notre équipe." },
];

export function SiteHeader() {
  const { route, navigate } = useSiteRouter();
  const { user, loading, signOut } = useSession();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const handleNav = (r: SiteRoute) => {
    setMobileOpen(false);
    navigate(r);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("home");
  };

  const initials = user
    ? ((user.firstName?.[0] ?? "") + (user.lastName?.[0] ?? "")).toUpperCase() || user.email[0].toUpperCase()
    : "";

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/70 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <button
          onClick={() => handleNav("home")}
          className="flex items-center transition-opacity hover:opacity-80"
          aria-label="Accueil COORIZON"
        >
          <Logo size="sm" />
        </button>

        {/* Desktop nav */}
        <NavigationMenu className="hidden xl:flex max-w-none">
          <NavigationMenuList>
            <NavigationMenuItem>
              <NavigationMenuLink
                className={cn(navigationMenuTriggerStyle(), route === "work-in-italy" && "text-brand")}
                onClick={() => handleNav("work-in-italy")}
              >
                Travailler en Italie
              </NavigationMenuLink>
            </NavigationMenuItem>
            <NavigationMenuItem>
              <NavigationMenuLink
                className={cn(navigationMenuTriggerStyle(), route === "plus-coorizon" && "text-brand")}
                onClick={() => handleNav("plus-coorizon")}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-brand" />
                  Espace coorizon
                </span>
              </NavigationMenuLink>
            </NavigationMenuItem>
            <NavigationMenuItem>
              <NavigationMenuLink
                className={cn(navigationMenuTriggerStyle(), route === "how-it-works" && "text-brand")}
                onClick={() => handleNav("how-it-works")}
              >
                Comment ça marche
              </NavigationMenuLink>
            </NavigationMenuItem>
            <NavigationMenuItem>
              <NavigationMenuLink
                className={cn(navigationMenuTriggerStyle(), route === "contact" && "text-brand")}
                onClick={() => handleNav("contact")}
              >
                Contact
              </NavigationMenuLink>
            </NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>

        <div className="hidden items-center gap-2 xl:flex">
          {/* Téléphone direct — infos & inscription */}
          <a
            href="tel:710907070"
            className="mr-1 inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-brand px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand/90"
            aria-label="Infos et inscription — appelez COORIZON au 71 090 70 70"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20">
              <Phone className="h-3.5 w-3.5 text-white" />
            </span>
            Infos
            <span aria-hidden="true" className="h-4 w-px bg-white/30" />
            <span>71 090 70 70</span>
          </a>
          {loading ? (
            <div className="h-9 w-9 animate-pulse rounded-full bg-muted" />
          ) : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2 rounded-full border border-border py-1 pl-1 pr-3 transition-colors hover:bg-accent">
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className="bg-brand/10 text-xs text-brand">{initials}</AvatarFallback>
                  </Avatar>
                  <span className="max-w-[120px] truncate text-sm font-medium">
                    {user.firstName ?? user.email.split("@")[0]}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel>
                  <div className="flex flex-col">
                    <span className="truncate text-sm font-semibold">{user.firstName ? `${user.firstName} ${user.lastName ?? ""}`.trim() : user.email}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] ?? user.role}
                      {user.status === "Pending" && " · En attente"}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => handleNav("dashboard")}>
                  <LayoutDashboard className="mr-2 h-4 w-4" />
                  Mon espace
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
                  <LogOut className="mr-2 h-4 w-4" />
                  Se déconnecter
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Button variant="ghost" onClick={() => handleNav("login")}>
                Connexion
              </Button>
              <Button onClick={() => handleNav("register-candidate")} className="bg-brand hover:bg-brand/90">
                Inscription Candidat
              </Button>
            </>
          )}
        </div>

        {/* Mobile menu */}
        <div className="xl:hidden">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Ouvrir le menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] sm:w-[360px]">
              <SheetTitle className="sr-only">Menu de navigation</SheetTitle>
              <div className="flex h-full flex-col">
                <div className="flex items-center justify-between border-b pb-4">
                  <Logo size="sm" />
                  <SheetClose asChild>
                    <Button variant="ghost" size="icon" aria-label="Fermer">
                      <ChevronDown className="h-5 w-5 rotate-180" />
                    </Button>
                  </SheetClose>
                </div>
                <nav className="flex-1 overflow-y-auto py-4 custom-scrollbar">
                  <ul className="space-y-1">
                    {mainNav.map((item) => (
                      <li key={item.route}>
                        <button
                          onClick={() => handleNav(item.route)}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors hover:bg-accent",
                            route === item.route && "bg-accent text-brand"
                          )}
                        >
                          <item.icon className="h-4 w-4 text-brand" />
                          {item.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </nav>
                <div className="space-y-2 border-t pt-4">
                  {/* Téléphone direct — infos & inscription */}
                  <a
                    href="tel:710907070"
                    className="flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-brand px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand/90"
                    aria-label="Infos et inscription — appelez COORIZON au 71 090 70 70"
                  >
                    <Phone className="h-4 w-4" />
                    Infos
                    <span aria-hidden="true" className="h-4 w-px bg-white/30" />
                    <span>71 090 70 70</span>
                  </a>
                  {user ? (
                    <>
                      <div className="rounded-lg bg-accent px-3 py-2 text-sm">
                        <div className="font-semibold text-navy">
                          {user.firstName ? `${user.firstName} ${user.lastName ?? ""}`.trim() : user.email}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] ?? user.role}
                        </div>
                      </div>
                      <Button className="w-full bg-brand hover:bg-brand/90" onClick={() => handleNav("dashboard")}>
                        <LayoutDashboard className="mr-2 h-4 w-4" />
                        Mon espace
                      </Button>
                      <Button variant="outline" className="w-full" onClick={handleSignOut}>
                        <LogOut className="mr-2 h-4 w-4" />
                        Se déconnecter
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button variant="outline" className="w-full" onClick={() => handleNav("login")}>
                        Connexion
                      </Button>
                      <Button className="w-full bg-brand hover:bg-brand/90" onClick={() => handleNav("register-candidate")}>
                        Inscription Candidat
                      </Button>
                      <Button variant="secondary" className="w-full" onClick={() => handleNav("register-recruiter")}>
                        Je suis entreprise
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
