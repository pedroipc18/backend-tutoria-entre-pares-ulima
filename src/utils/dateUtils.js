/**
 * Utilidades de fecha y hora del servidor (Perú / Universidad de Lima — America/Lima)
 */

export function getLimaNowParts() {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date()).map((p) => [p.type, p.value])
  );
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return {
    dateIso: `${parts.year}-${parts.month}-${parts.day}`,
    timeHhMm: `${hour}:${parts.minute}`,
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
  };
}

export function getTodayIso() {
  return getLimaNowParts().dateIso;
}

export function getCurrentWeekMondayIso() {
  const { year, month, day } = getLimaNowParts();
  const local = new Date(year, month - 1, day);
  const dow = local.getDay(); // 0=Dom, 1=Lun, ..., 6=Sáb
  const diffToMonday = dow === 0 ? 1 : 1 - dow;
  local.setDate(local.getDate() + diffToMonday);
  return toIsoDate(local);
}

export function isSlotInPast(dateStr, startHour = '00:00') {
  if (!dateStr) return false;
  const { dateIso, timeHhMm } = getLimaNowParts();
  const cleanDate = String(dateStr).split('T')[0];
  if (cleanDate < dateIso) return true;
  if (cleanDate > dateIso) return false;
  return timeToMinutes(startHour) < timeToMinutes(timeHhMm);
}

export const REFERENCE_WEEK_START = getCurrentWeekMondayIso();

const MONTHS_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre',
];

const WEEKDAYS_ES = [
  'domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado',
];

export const DAY_INDEX_TO_KEY = {
  1: 'lun',
  2: 'mar',
  3: 'mie',
  4: 'jue',
  5: 'vie',
  6: 'sab',
};

export function parseLocalDate(dateStr) {
  if (!dateStr) return new Date(2026, 8, 14);
  const [y, m, d] = String(dateStr).split('T')[0].split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr, days) {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '—';
  const d = parseLocalDate(dateStr);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function formatLongDate(dateStr) {
  if (!dateStr) return '—';
  const d = parseLocalDate(dateStr);
  const weekday = WEEKDAYS_ES[d.getDay()];
  const dayCap = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${dayCap} ${formatShortDate(dateStr)}`;
}

export function getMonthShortLabel(yyyyMm) {
  const [, mm] = String(yyyyMm).split('-');
  const idx = Number(mm) - 1;
  const name = MONTHS_ES[idx] || yyyyMm;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function timeToMinutes(hhmm = '00:00') {
  const [h, m] = String(hhmm).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMinutes) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getEndHour(startHour, durationMinutes = 60) {
  const startMin = timeToMinutes(startHour);
  const duration = Number(durationMinutes) || 60;
  return minutesToTime(startMin + duration);
}

export function slotsOverlap(startA, endA, startB, endB) {
  const a1 = timeToMinutes(startA);
  const a2 = timeToMinutes(endA);
  const b1 = timeToMinutes(startB);
  const b2 = timeToMinutes(endB);
  return a1 < b2 && b1 < a2;
}

export function getWeekDates(mondayIso = getCurrentWeekMondayIso()) {
  const keys = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
  const shorts = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  return keys.map((key, idx) => {
    const iso = addDays(mondayIso, idx);
    const d = parseLocalDate(iso);
    return {
      key,
      short: shorts[idx],
      dayNum: d.getDate(),
      iso,
      formatted: formatShortDate(iso),
    };
  });
}

export function getDayKeyFromIso(dateStr) {
  const d = parseLocalDate(dateStr);
  return DAY_INDEX_TO_KEY[d.getDay()] || null;
}

export function isHourWithinException(hour, exceptionRange) {
  if (exceptionRange === 'todo_el_dia') return true;
  const [start, end] = String(exceptionRange).split('-');
  if (!start || !end) return false;
  return timeToMinutes(hour) >= timeToMinutes(start) && timeToMinutes(hour) < timeToMinutes(end);
}

export function buildSessionDateTime(dateStr, startHour) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const [h, min] = String(startHour).split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, h || 0, min || 0, 0, 0);
}

export function hoursBetweenDates(fromDate, toDate) {
  return (toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60);
}

export function daysSince(fromDate, now = new Date()) {
  const start = fromDate instanceof Date ? fromDate : new Date(fromDate);
  return (now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
}
