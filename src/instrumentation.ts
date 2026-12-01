/**
 * Next.js instrumentation hook — runs ONCE when the server starts.
 *
 * Starts the scheduled AI briefings (heure de Dakar) :
 *   09:00 · 19:00 chaque jour, vendredi 19:00, dernier jour du mois 19:00.
 * A DB-backed anti-duplicate guard (BriefingLog) prevents double sending
 * after restarts or redeploys.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { startBriefingScheduler } = await import("@/lib/briefing-scheduler");
    startBriefingScheduler();
  } catch (e) {
    console.error("[instrumentation] Impossible de démarrer le scheduler des briefings:", e);
  }
}
