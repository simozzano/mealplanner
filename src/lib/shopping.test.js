import { describe, it, expect } from 'vitest';
import { formatQty, normalizeUnit, lookupCategoria, lookupEmoji } from './shopping.js';

const settings = {
  categorie: [{ nome: 'Dispensa', emoji: '🫙' }],
  ingredienti: [{ nome: 'Farina', categoria: 'Dispensa', emoji: '🌾' }],
};

describe('formattazione', () => {
  it('formatQty', () => {
    expect(formatQty(1500, 'gr')).toBe('1,5 kg');
    expect(formatQty(250, 'ml')).toBe('250 ml');
    expect(formatQty(1200, 'ml')).toBe('1,2 lt');
    expect(formatQty(3, 'num.')).toBe('3');
  });
  it('normalizeUnit', () => {
    expect(normalizeUnit('Kg')).toBe('kg');
    expect(normalizeUnit('litri')).toBe('lt');
    expect(normalizeUnit('boh')).toBe('num.');
  });
});

describe('suggerimenti del form', () => {
  it('categoria da impostazioni, poi da voci presenti', () => {
    expect(lookupCategoria('farina', settings)).toBe('Dispensa');
    expect(lookupCategoria('Sale', settings, [{ nome: 'sale', categoria: 'Altro' }])).toBe('Altro');
    expect(lookupCategoria('Sale', settings)).toBe('');
  });
  it('emoji: ingrediente, poi categoria, poi carrello', () => {
    expect(lookupEmoji('Farina', 'Dispensa', settings)).toBe('🌾');
    expect(lookupEmoji('Pasta', 'Dispensa', settings)).toBe('🫙');
    expect(lookupEmoji('Pasta', 'Boh', settings)).toBe('🛒');
  });
});
