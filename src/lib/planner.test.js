import { describe, it, expect } from 'vitest';
import { startOfWeek, weekDays, shiftWeek, toISO, parseISO, groupBySlot } from './planner.js';

describe('settimana', () => {
  it('lunedì come inizio (domenica -> lunedì precedente)', () => {
    expect(toISO(startOfWeek(parseISO('2026-11-01')))).toBe('2026-10-26');
    expect(toISO(startOfWeek(parseISO('2026-10-26')))).toBe('2026-10-26');
    expect(toISO(startOfWeek(parseISO('2026-10-28')))).toBe('2026-10-26');
  });
  it('7 giorni lun-dom, attraversa il cambio mese', () => {
    const d = weekDays(parseISO('2026-10-28'));
    expect(d).toHaveLength(7);
    expect(d[0]).toBe('2026-10-26');
    expect(d[6]).toBe('2026-11-01');
  });
  it('navigazione settimane', () => {
    expect(toISO(shiftWeek(parseISO('2026-11-01'), 1))).toBe('2026-11-02');
    expect(toISO(shiftWeek(parseISO('2026-11-01'), -1))).toBe('2026-10-19');
  });
  it('groupBySlot', () => {
    const g = groupBySlot([{ id: 1, data: '2026-11-01', pasto: 'cena' }]);
    expect(g['2026-11-01|cena']).toHaveLength(1);
  });
});
