export const MEALS = [
  { key: 'colazione', label: 'Colazione' },
  { key: 'pranzo', label: 'Pranzo' },
  { key: 'cena', label: 'Cena' },
  { key: 'snack', label: 'Snack' },
];
export const DEFAULT_PERSONS = 2;

const pad = (n) => String(n).padStart(2, '0');

/** Data locale -> 'YYYY-MM-DD' */
export function toISO(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 'YYYY-MM-DD' -> Date locale (mezzanotte) */
export function parseISO(s) {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date, n) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + n);
  return d;
}

/** Lunedì della settimana che contiene `date`. */
export function startOfWeek(date) {
  const offset = (date.getDay() + 6) % 7; // lun=0 ... dom=6
  return addDays(date, -offset);
}

/** Array di 7 date ISO (lun-dom) della settimana contenente `date`. */
export function weekDays(date) {
  const start = startOfWeek(date);
  return Array.from({ length: 7 }, (_, i) => toISO(addDays(start, i)));
}

export function shiftWeek(date, delta) {
  return addDays(startOfWeek(date), delta * 7);
}

export const DAY_OPTIONS = [7, 15, 31];
export const DEFAULT_DAYS = 15;
export const DEFAULT_PLAN_MEALS = ['pranzo', 'cena'];

/** Preferenze del Piano di una persona: { days: 7|15|31, meals: [chiavi pasto] }. */
export function planPrefs(person) {
  const days = Number(person?.giorniVisibili);
  const meals = String(person?.pastiPianificati || '').split(',').filter((k) => MEALS.some((m) => m.key === k));
  return { days: DAY_OPTIONS.includes(days) ? days : DEFAULT_DAYS, meals: meals.length ? meals : DEFAULT_PLAN_MEALS };
}

const range = (first, n) => Array.from({ length: n }, (_, i) => toISO(addDays(first, i)));

/**
 * Giorni del periodo corrente: 7 = settimana (lun-dom), 15 = quindicina del mese (1-15 / 16-fine),
 * 31 = mese di calendario. Ritorna { days: [iso], first, last }.
 */
export function periodFor(anchor, size) {
  let start;
  let n;
  if (size === 7) {
    start = startOfWeek(anchor);
    n = 7;
  } else if (size === 15) {
    const first = anchor.getDate() <= 15;
    start = new Date(anchor.getFullYear(), anchor.getMonth(), first ? 1 : 16);
    n = first ? 15 : new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate() - 15;
  } else {
    start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    n = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  }
  const days = range(start, n);
  return { days, first: days[0], last: days[n - 1] };
}

/** Un'ancora nel periodo precedente (-1) o successivo (+1). */
export function shiftPeriod(anchor, size, delta) {
  if (size === 7) return addDays(startOfWeek(anchor), delta * 7);
  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  if (size === 31) return new Date(y, m + delta, 1);
  const firstHalf = anchor.getDate() <= 15;
  if (delta > 0) return firstHalf ? new Date(y, m, 16) : new Date(y, m + 1, 1);
  return firstHalf ? new Date(y, m - 1, 16) : new Date(y, m, 1);
}

/** Una giornata saltata è una riga Planner con pasto = 'saltato' (nessuna ricetta, nessun ingrediente). */
export const SKIP = 'saltato';

/** Set delle date ISO che hanno almeno un pasto (esclusi i giorni saltati). */
export const datesWithMeals = (rows) => new Set(rows.filter((r) => r.pasto !== SKIP).map(rowDate));

/** Set delle date ISO segnate come saltate. */
export const datesSkipped = (rows) => new Set(rows.filter((r) => r.pasto === SKIP).map(rowDate));

/** Normalizza il valore data di una riga (il foglio potrebbe restituire Date o stringa). */
export function rowDate(row) {
  const v = row.data;
  return v instanceof Date ? toISO(v) : String(v).slice(0, 10);
}

/** Indicizza le righe per `${data}|${pasto}` -> array (più pasti nello stesso slot sono ammessi). */
export function groupBySlot(rows) {
  const map = {};
  for (const r of rows) {
    const k = `${rowDate(r)}|${r.pasto}`;
    (map[k] ||= []).push(r);
  }
  return map;
}

/**
 * Stato di un giorno rispetto ai pasti da pianificare `required` (chiavi):
 * 'skip' giornata saltata, 'ok' tutti i pasti, 'partial' solo alcuni, 'empty' nessuno.
 */
export function dayStatus(iso, { skipped, slots }, required) {
  if (skipped.has(iso)) return 'skip';
  const have = required.filter((p) => slots[`${iso}|${p}`]?.length).length;
  if (required.length && have === required.length) return 'ok';
  return have ? 'partial' : 'empty';
}
