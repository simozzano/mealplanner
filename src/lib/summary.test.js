import { describe, it, expect } from 'vitest';
import { kcalStatus, todayAndTomorrow } from './summary.js';

describe('kcalStatus', () => {
  it('soglie 90% e 110%', () => {
    expect(kcalStatus(1800, 2000)).toBe('ok');
    expect(kcalStatus(2200, 2000)).toBe('ok');
    expect(kcalStatus(1799, 2000)).toBe('low');
    expect(kcalStatus(2201, 2000)).toBe('high');
  });
  it('dati mancanti', () => {
    expect(kcalStatus(null, 2000)).toBeNull();
    expect(kcalStatus(1500, 0)).toBeNull();
    expect(kcalStatus(undefined, undefined)).toBeNull();
  });
});

describe('todayAndTomorrow', () => {
  const now = new Date(2026, 11, 24, 10);
  it('raggruppa per giorno, ordina i pasti e segnala i giorni saltati', () => {
    const rows = [
      { id: '1', data: '2026-12-24', pasto: 'cena', ricetta: { titolo: 'Zuppa' } },
      { id: '2', data: '2026-12-24', pasto: 'pranzo', ricetta: null },
      { id: '3', data: '2026-12-25', pasto: 'saltato' },
      { id: '4', data: '2026-12-26', pasto: 'pranzo', ricetta: { titolo: 'Fuori' } },
    ];
    const [oggi, domani] = todayAndTomorrow(rows, now);
    expect(oggi.meals.map((m) => [m.pasto, m.titolo])).toEqual([['Pranzo', 'Ricetta eliminata'], ['Cena', 'Zuppa']]);
    expect(domani.skipped).toBe(true);
    expect(domani.meals).toEqual([]);
    expect([oggi.label, domani.label]).toEqual(['Oggi', 'Domani']);
  });
});
