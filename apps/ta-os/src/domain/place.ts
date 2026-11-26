/**
 * Where the person is in the app, kept across a page refresh.
 *
 * The app runs in an iframe inside the Power Apps player, which gives it no way to change the address bar. So the
 * place is kept in the tab's session storage, under the link the app was opened with: a refresh (same link) comes back
 * to the same place, while a new link from a card or the agent opens where that link points.
 */

export interface Place {
  reqId: string | null;
  /** The requisition tab (with reqId) or the top-level section. */
  page: string | null;
  /** The section the requisition was opened from, for the back link. */
  section?: string | null;
  /** The Settings page that was open. */
  settings?: string | null;
  applicationId: string | null;
  scorecardId?: string | null;
}

const PREFIX = 'ta-os.place:';

/** The launch link's query parameters, in a stable order. */
export function placeKey(queryParams: Record<string, string>): string {
  return PREFIX + JSON.stringify(Object.keys(queryParams).sort().map((k) => [k, queryParams[k]]));
}

export function readPlace(storage: Storage | undefined, key: string): Place | null {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<Place>;
    const text = (v: unknown) => (typeof v === 'string' ? v : null);
    return { reqId: text(p.reqId), page: text(p.page), section: text(p.section), settings: text(p.settings), applicationId: text(p.applicationId), scorecardId: text(p.scorecardId) };
  } catch {
    return null;
  }
}

export function writePlace(storage: Storage | undefined, key: string, place: Place): void {
  try {
    storage?.setItem(key, JSON.stringify(place));
  } catch {
    // Storage blocked (private window, partitioned iframe): a refresh then opens where the link points.
  }
}

export function sessionStore(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}
