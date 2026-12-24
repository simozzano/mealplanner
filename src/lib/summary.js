import { MEALS, SKIP, rowDate, addDays, toISO, parseISO } from './planner.js';

/** Stato delle kcal: 'ok' tra 90% e 110% dell'obiettivo, 'low' sotto, 'high' sopra, null se i dati mancano. */
export function kcalStatus(taken, target) {
  const t = Number(taken);
  const g = Number(target);
  if (taken === null || taken === undefined || !Number.isFinite(t) || !Number.isFinite(g) || g <= 0) return null;
  if (t < g * 0.9) return 'low';
  if (t > g * 1.1) return 'high';
  return 'ok';
}

/** Intestazione: "Giovedì 24 dicembre". */
export function headerDate(date = new Date()) {
  const w = date.toLocaleDateString('it-IT', { weekday: 'long' });
  return `${w.charAt(0).toUpperCase()}${w.slice(1)} ${date.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}`;
}

/** Pasti di un giorno (ordinati per momento) -> [{ id, pasto, titolo, foto, persone }] */
export function dayMeals(rows, iso) {
  const order = Object.fromEntries(MEALS.map((m, n) => [m.key, n]));
  return rows
    .filter((r) => rowDate(r) === iso && r.pasto !== SKIP)
    .sort((a, b) => (order[a.pasto] ?? 9) - (order[b.pasto] ?? 9))
    .map((r) => ({
      id: r.id,
      pasto: MEALS.find((m) => m.key === r.pasto)?.label || r.pasto,
      titolo: r.ricetta?.titolo || 'Ricetta eliminata',
      foto: r.ricetta?.foto || '',
      persone: r.persone,
    }));
}

/** Pasti di oggi e domani -> [{ iso, label, short, skipped, meals }] */
export function todayAndTomorrow(rows, now = new Date()) {
  const days = [
    { iso: toISO(now), label: 'Oggi' },
    { iso: toISO(addDays(now, 1)), label: 'Domani' },
  ];
  return days.map((d) => ({
    ...d,
    short: parseISO(d.iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }),
    skipped: rows.some((r) => rowDate(r) === d.iso && r.pasto === SKIP),
    meals: dayMeals(rows, d.iso),
  }));
}
