import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, validatePasswordPolicy, validateEmail } from "@/lib/auth/password";
import { ROLES } from "@/lib/permissions";
import { audit } from "@/lib/auth/audit";
import { fireEvent, EVENTS } from "@/lib/automation";
import { notifyAdmins } from "@/lib/notifications";
import { sendEmail, sendAdminAlert, emailWrap } from "@/lib/email";

/**
 * POST /api/auth/register-candidate
 *
 * Registers a new candidate user with the "Candidate" role and an empty
 * candidate profile. Candidates are immediately Active (no admin validation
 * needed — only recruiters require validation).
 *
 * ALL rubriques of the registration form are MANDATORY (client + server
 * side enforcement): firstName, lastName, email, password, phone,
 * dateOfBirth, placeOfBirth, nationality, residenceCountry, profession,
 * educationLevel, department (centre de formation) and preferredItalianRegion.
 * `city` is OPTIONAL (removed from the registration form).
 *
 * Body:
 *   firstName, lastName, email, password, phone, dateOfBirth, placeOfBirth,
 *   nationality, residenceCountry, city?, desiredJob?, sector?, italianLevel?,
 *   profession, educationLevel, department, preferredItalianRegion
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body) {
      return Response.json({ error: "Données invalides." }, { status: 400 });
    }

    const firstName = typeof body.firstName === "string" ? body.firstName.trim() : "";
    const lastName = typeof body.lastName === "string" ? body.lastName.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";

    // ─── Mandatory rubriques (server-side enforcement) ────────────────────
    const str = (v: unknown): string =>
      typeof v === "string" && v.trim() ? v.trim() : "";
    const nationality = str(body.nationality);
    const residenceCountry = str(body.residenceCountry);
    const city = str(body.city);
    const profession = str(body.profession);
    const educationLevel = str(body.educationLevel);
    const department = str(body.department);
    const preferredItalianRegion = str(body.preferredItalianRegion);

    // ─── Naissance (date + lieu) ────────────────────────────────────────────
    const placeOfBirth = str(body.placeOfBirth);
    const dobRaw = typeof body.dateOfBirth === "string" ? body.dateOfBirth.trim() : "";
    let dateOfBirth: Date | null = null;
    if (dobRaw) {
      const parsed = new Date(`${dobRaw}T00:00:00.000Z`);
      if (!Number.isNaN(parsed.getTime())) dateOfBirth = parsed;
    }
    if (!dateOfBirth) {
      return Response.json(
        { error: "La date de naissance est obligatoire." },
        { status: 400 }
      );
    }
    if (!placeOfBirth) {
      return Response.json(
        { error: "Le lieu de naissance est obligatoire." },
        { status: 400 }
      );
    }

    if (!firstName || !lastName) {
      return Response.json({ error: "Le prénom et le nom sont requis." }, { status: 400 });
    }
    if (!phone) {
      return Response.json(
        { error: "Le téléphone est obligatoire." },
        { status: 400 }
      );
    }
    if (!profession || !educationLevel) {
      return Response.json(
        { error: "La profession et le niveau d'études sont obligatoires." },
        { status: 400 }
      );
    }
    if (!department) {
      return Response.json(
        { error: "Le centre de formation (département) est obligatoire." },
        { status: 400 }
      );
    }
    if (!preferredItalianRegion) {
      return Response.json(
        { error: "La région italienne souhaitée est obligatoire." },
        { status: 400 }
      );
    }
    if (!nationality || !residenceCountry) {
      return Response.json(
        { error: "La nationalité et le pays de résidence sont obligatoires." },
        { status: 400 }
      );
    }
    const emailErr = validateEmail(email);
    if (emailErr) return Response.json({ error: emailErr }, { status: 400 });
    const pwdErr = validatePasswordPolicy(password);
    if (pwdErr) return Response.json({ error: pwdErr }, { status: 400 });

    // Uniqueness
    const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      return Response.json({ error: "Un compte existe déjà avec cette adresse email." }, { status: 409 });
    }

    const passwordHash = await hashPassword(password);

    // desiredJob falls back to the chosen profession.
    const desiredJob = profession;

    // Create user + candidate profile in a transaction
    const user = await db.user.create({
      data: {
        email,
        passwordHash,
        role: ROLES.Candidate,
        status: "Active",
        firstName,
        lastName,
        phone,
        candidateProfile: {
          create: {
            nationality,
            residenceCountry,
            city: city || null,
            dateOfBirth,
            placeOfBirth,
            desiredJob,
            sector: typeof body.sector === "string" ? body.sector : null,
            profession,
            educationLevel,
            department,
            preferredItalianRegion,
            italianLevel: validLevel(body.italianLevel),
          },
        },
      },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        firstName: true,
        lastName: true,
      },
    });

    await audit({
      action: "candidate.register",
      targetType: "User",
      targetId: user.id,
      metadata: { email: user.email },
      req,
    });

    // Fire the automation event (logs to journal + dispatches to webhooks) and
    // welcome the candidate with an in-app notification.
    await fireEvent({
      type: EVENTS.CANDIDATE_REGISTERED,
      targetType: "User",
      targetId: user.id,
      actorId: user.id,
      payload: { email: user.email, firstName: user.firstName },
      notifyUserId: user.id,
      notifyType: "Success",
      notifyTitle: "Bienvenue sur COORIZON !",
      notifyMessage: "Votre compte candidat a été créé.",
      notifyLink: "/candidate",
    });

    // Welcome email to the new candidate.
    await sendEmail({
      to: user.email,
      subject: "Bienvenue sur COORIZON — votre compte candidat est actif",
      body: emailWrap("Bienvenue sur COORIZON !", [
        `Bonjour ${user.firstName ?? ""} ${user.lastName ?? ""},`.trim(),
        "",
        "Votre compte candidat a été créé avec succès.",
        "Connectez-vous pour compléter votre profil et découvrir les offres d'emploi en Italie.",
        "Pour accéder aux formations et aux offres, acquérez le Forfait Formation depuis votre espace.",
      ]),
      template: "registration",
      userId: user.id,
    });

    // Visual notification + alert email for the administration: the
    // Utilisateurs tab will display a badge until the admin opens it.
    await notifyAdmins({
      type: "Success",
      title: "Nouveau candidat inscrit",
      message: `${user.firstName ?? ""} ${user.lastName ?? ""} (${user.email}) vient de créer un compte candidat.`,
      link: "dashboard?section=users",
    });
    await sendAdminAlert(
      "COORIZON — Nouveau candidat inscrit",
      emailWrap("Nouveau candidat inscrit", [
        `Nom : ${user.firstName ?? ""} ${user.lastName ?? ""}`.trim(),
        `Email : ${user.email}`,
        "",
        "Un badge « Nouveautés » est visible dans l'onglet Utilisateurs du back-office.",
      ]),
      "registration"
    );

    return Response.json(
      {
        user,
        message: "Compte candidat créé avec succès. Vous pouvez vous connecter.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[register-candidate]", error);
    return Response.json({ error: "Une erreur est survenue lors de l'inscription." }, { status: 500 });
  }
}

function validLevel(value: unknown) {
  const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
  if (typeof value === "string" && levels.includes(value)) return value as "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
  return null;
}
