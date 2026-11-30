import type { CalendarEvent, HomeData } from '../data/types';
import { startOfDay } from './tasks';

/** A requisition code (REQ-1000) or a candidate code (C-0001) anywhere in an invitation's subject or body. */
const REQ_CODE = /\bREQ-\d{3,}\b/gi;
const CANDIDATE_CODE = /\bC-\d{4,}\b/gi;

export interface InterviewLink {
  reqId: string | null;
  reqLabel: string | null;
  applicationId: string | null;
  candidateCode: string | null;
}

export interface LinkedEvent extends CalendarEvent {
  /** Set when the event names a requisition or candidate GTAOS knows: then it is an interview. */
  interview: InterviewLink | null;
}

export function codesIn(text: string): { reqCodes: string[]; candidateCodes: string[] } {
  const up = (m: RegExpMatchArray | null) => [...new Set((m ?? []).map((x) => x.toUpperCase()))];
  return { reqCodes: up(text.match(REQ_CODE)), candidateCodes: up(text.match(CANDIDATE_CODE)) };
}

/**
 * Links an event to the requisition and candidate its codes name. A candidate code alone links to the requisition where
 * that candidate is in Interview, else the first that has them; a requisition code alone links to the requisition.
 */
export function linkEvent(event: CalendarEvent, homes: HomeData[]): LinkedEvent {
  const { reqCodes, candidateCodes } = codesIn(`${event.subject} ${event.preview ?? ''}`);
  const byCode = homes.filter((h) => reqCodes.includes(h.requisition.code.toUpperCase()));
  const pool = byCode.length ? byCode : homes;
  for (const code of candidateCodes) {
    const hits = pool.flatMap((h) => h.applications.filter((a) => a.code.toUpperCase() === code).map((a) => ({ h, a })));
    const hit = hits.find((x) => x.a.queue === 'Interview') ?? hits[0];
    if (hit) {
      return {
        ...event,
        interview: { reqId: hit.h.requisition.id, reqLabel: `${hit.h.requisition.code} ${hit.h.requisition.name}`, applicationId: hit.a.id, candidateCode: hit.a.code },
      };
    }
  }
  const req = byCode[0];
  if (req) return { ...event, interview: { reqId: req.requisition.id, reqLabel: `${req.requisition.code} ${req.requisition.name}`, applicationId: null, candidateCode: candidateCodes[0] ?? null } };
  return { ...event, interview: null };
}

/** Monday to Sunday of the week holding `day`. */
export function weekOf(day: Date): Date[] {
  const start = startOfDay(day);
  const monday = new Date(start.getFullYear(), start.getMonth(), start.getDate() - ((start.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** Events that touch `day` (an all-day or multi-day event shows on each of its days), by start time. */
export function eventsOn<T extends CalendarEvent>(events: T[], day: Date): T[] {
  const from = startOfDay(day).getTime();
  const to = from + 86_400_000;
  return events
    .filter((e) => new Date(e.start).getTime() < to && new Date(e.end).getTime() > from)
    .sort((a, b) => Number(b.isAllDay) - Number(a.isAllDay) || a.start.localeCompare(b.start));
}

/** The window to ask Outlook for: the whole week of `day`, as ISO times. */
export function weekRange(day: Date): { start: string; end: string } {
  const days = weekOf(day);
  const end = new Date(days[6]!.getFullYear(), days[6]!.getMonth(), days[6]!.getDate() + 1);
  return { start: days[0]!.toISOString(), end: end.toISOString() };
}

const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

/** "9:30 AM – 10:15 AM", or "All day". */
export function timeRange(event: CalendarEvent): string {
  if (event.isAllDay) return 'All day';
  return `${time.format(new Date(event.start))} – ${time.format(new Date(event.end))}`;
}

/** The subject GTAOS suggests for an interview invitation, so it shows up as one. */
export function suggestedSubject(reqCode: string, candidateCode: string): string {
  return `${reqCode} · ${candidateCode} interview`;
}
