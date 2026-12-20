/**
 * A person's own launch of a satellite: switching it on or off for themselves, never for the team. The dev server writes
 *  it to `.orbito/local/satellites.json` (`POST /__orbito/satellites`); the dev server then pushes the new list to the board in place (`satellitesLive.ts`), so the
 * answer carries no state. The one place that knows the address and the shape.
 */
export type LaunchResult = { ok: true } | { ok: false; error: string };

export const launchSatellite = async (id: string, on: boolean): Promise<LaunchResult> => {
  try {
    const r = await fetch('/__orbito/satellites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, on }),
    });
    const body = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string };

    if (r.ok && body.ok !== false) return { ok: true };

    return { ok: false, error: body.error ?? `${r.status} ${r.statusText}`.trim() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
};
