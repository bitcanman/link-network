// A subscribable iCalendar feed of every MSTC event: the hand-maintained
// entries plus the forwarded-email ones (events.mstc already merges both).
// The MSTC page's Calendar tile links here, so a student can subscribe once in
// Apple Calendar, Google Calendar or Outlook and pick up new events as the
// calendar app refreshes the feed.
//
//   /api/mstc-calendar.ics               every event
//   /api/mstc-calendar.ics?mode=remote   online events only
//   /api/mstc-calendar.ics?mode=inperson in-person events only
//
// Remote vs in person is read from the `where` text (there is no field for it).
// An event that is online with optional in-person viewing counts as both.
export const config = {path: '/api/mstc-calendar.ics'};
import {events} from '../lib/events.mjs';

const REMOTE = /\b(online|virtual|zoom|remote|webinar|livestream)\b/i;
const IN_PERSON = /\bin[- ]person\b/i;
export const isRemote = e => REMOTE.test(e.where || '');
export const isInPerson = e => !isRemote(e) || IN_PERSON.test(e.where || '');

// The page's own time strings: "5:00–7:00 PM", "9:00 AM – 5:30 PM", "6:30 PM",
// "Deadline: 11:59 PM". Anything else ("Deadline: October 16", "No class
// sessions", "") makes an all-day event.
function parseTimes(time) {
  const s = String(time || '').replace(/\s+/g, ' ');
  const m = s.match(/^(?:Deadline: )?(\d{1,2})(?::(\d{2}))? ?(AM|PM)?(?: ?[–-] ?(\d{1,2})(?::(\d{2}))? ?(AM|PM))?$/i);
  if (!m) return null;
  const endAp = (m[6] || m[3] || '').toUpperCase();
  const startAp = (m[3] || endAp).toUpperCase();
  if (!startAp) return null;
  const to24 = (h, ap) => (Number(h) % 12) + (ap === 'PM' ? 12 : 0);
  const start = [to24(m[1], startAp), Number(m[2] || 0)];
  let end = m[4] ? [to24(m[4], endAp), Number(m[5] || 0)] : [start[0] + 1, start[1]];
  if (end[0] >= 24) end = [23, 59];
  return {start, end};
}

const pad = n => String(n).padStart(2, '0');
const ymd = iso => iso.replace(/-/g, '');
const nextDay = iso => {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
// RFC 5545 text escaping, then folding at 75 octets.
const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function fold(line) {
  const out = [];
  let cur = '';
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > 74) { out.push(cur); cur = ' ' + ch; }
    else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n');
}

const VTIMEZONE = [
  'BEGIN:VTIMEZONE', 'TZID:America/Chicago',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0600', 'TZOFFSETTO:-0500', 'TZNAME:CDT', 'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:-0500', 'TZOFFSETTO:-0600', 'TZNAME:CST', 'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD',
  'END:VTIMEZONE'
];

function vevent(e, stamp) {
  const t = e.endDate ? null : parseTimes(e.time);
  const lines = ['BEGIN:VEVENT', 'UID:' + e.id + '@longhornlinks.com', 'DTSTAMP:' + stamp];
  if (t) {
    const d = ymd(e.date);
    lines.push('DTSTART;TZID=America/Chicago:' + d + 'T' + pad(t.start[0]) + pad(t.start[1]) + '00');
    lines.push('DTEND;TZID=America/Chicago:' + d + 'T' + pad(t.end[0]) + pad(t.end[1]) + '00');
  } else {
    lines.push('DTSTART;VALUE=DATE:' + ymd(e.date));
    lines.push('DTEND;VALUE=DATE:' + ymd(nextDay(e.endDate || e.date)));
  }
  lines.push('SUMMARY:' + esc(e.title));
  if (e.where) lines.push('LOCATION:' + esc(e.where));
  const desc = [e.kind && e.kind !== 'Event' ? e.kind : '', e.time && !t ? e.time : '', e.desc, e.cost ? 'Cost: ' + e.cost : ''].filter(Boolean).join('\n\n');
  if (desc) lines.push('DESCRIPTION:' + esc(desc));
  if (e.url) lines.push('URL:' + e.url);
  lines.push('END:VEVENT');
  return lines.map(fold).join('\r\n');
}

export default async function handler(req) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', {status: 405});
  const mode = new URL(req.url).searchParams.get('mode');
  const pick = mode === 'remote' ? isRemote : mode === 'inperson' ? isInPerson : () => true;
  const list = (events.mstc || []).filter(e => e && e.title && /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') && pick(e));
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const name = 'MSTC events' + (mode === 'remote' ? ' (remote)' : mode === 'inperson' ? ' (in person)' : '');
  const body = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Longhorn Links//MSTC events//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + name, 'X-WR-TIMEZONE:America/Chicago', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H',
    ...VTIMEZONE,
    ...list.map(e => vevent(e, stamp)),
    'END:VCALENDAR', ''
  ].join('\r\n');
  return new Response(req.method === 'HEAD' ? null : body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="mstc-events.ics"',
      'Cache-Control': 'public, max-age=900',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}
