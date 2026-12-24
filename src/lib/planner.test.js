import { describe, it, expect } from 'vitest';
import {
  startOfWeek, weekDays, shiftWeek, toISO, parseISO, groupBySlot, periodFor, shiftPeriod, dayStatus, planPrefs,
} from './planner.js';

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

describe('periodi del piano', () => {
  const d = (s) => parseISO(s);
  it('7 = settimana lun-dom', () => {
    const p = periodFor(d('2026-12-24'), 7);
    expect([p.first, p.last, p.days.length]).toEqual(['2026-12-21', '2026-12-27', 7]);
  });
  it('15 = quindicina del mese', () => {
    expect(periodFor(d('2026-12-10'), 15)).toMatchObject({ first: '2026-12-01', last: '2026-12-15' });
    const p = periodFor(d('2026-12-24'), 15);
    expect([p.first, p.last, p.days.length]).toEqual(['2026-12-16', '2026-12-31', 16]);
    expect(periodFor(d('2026-02-20'), 15).last).toBe('2026-02-28');
  });
  it('31 = mese di calendario', () => {
    const p = periodFor(d('2026-11-10'), 31);
    expect([p.first, p.last, p.days.length]).toEqual(['2026-11-01', '2026-11-30', 30]);
  });
  it('spostamento tra periodi', () => {
    expect(toISO(shiftPeriod(d('2026-12-24'), 7, 1))).toBe('2026-12-28');
    expect(toISO(shiftPeriod(d('2026-12-24'), 15, 1))).toBe('2027-01-01');
    expect(toISO(shiftPeriod(d('2026-12-24'), 15, -1))).toBe('2026-12-01');
    expect(toISO(shiftPeriod(d('2026-12-05'), 15, -1))).toBe('2026-11-16');
    expect(toISO(shiftPeriod(d('2026-12-05'), 15, 1))).toBe('2026-12-16');
    expect(toISO(shiftPeriod(d('2026-12-24'), 31, -1))).toBe('2026-11-01');
  });
});

describe('stato dei giorni', () => {
  const rows = [
    { data: '2026-12-21', pasto: 'pranzo' }, { data: '2026-12-21', pasto: 'cena' },
    { data: '2026-12-22', pasto: 'cena' },
    { data: '2026-12-24', pasto: 'saltato' }, { data: '2026-12-24', pasto: 'pranzo' },
  ];
  const ctx = { skipped: new Set(['2026-12-24']), slots: groupBySlot(rows) };
  it('verde, giallo, rosso, grigio', () => {
    const req = ['pranzo', 'cena'];
    expect(dayStatus('2026-12-21', ctx, req)).toBe('ok');
    expect(dayStatus('2026-12-22', ctx, req)).toBe('partial');
    expect(dayStatus('2026-12-23', ctx, req)).toBe('empty');
    expect(dayStatus('2026-12-24', ctx, req)).toBe('skip');
  });
  it('conta solo i pasti scelti', () => {
    expect(dayStatus('2026-12-22', ctx, ['cena'])).toBe('ok');
    expect(dayStatus('2026-12-22', ctx, ['colazione'])).toBe('empty');
  });
});

describe('planPrefs', () => {
  it('valori di default e valori salvati', () => {
    expect(planPrefs(null)).toEqual({ days: 15, meals: ['pranzo', 'cena'] });
    expect(planPrefs({ giorniVisibili: 7, pastiPianificati: 'colazione,cena,xx' })).toEqual({ days: 7, meals: ['colazione', 'cena'] });
    expect(planPrefs({ giorniVisibili: 10, pastiPianificati: '' }).days).toBe(15);
  });
});
