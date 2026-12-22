import { describe, it, expect } from 'vitest';
import { formatQuantity, parseRecipeText, parseIngredientLine } from './recipes.js';

describe('formatQuantity', () => {
  it('formatQuantity converte', () => {
    expect(formatQuantity(1500, 'gr')).toBe('1,5 kg');
    expect(formatQuantity(3, 'num.')).toBe('3');
  });
});

describe('parseIngredientLine', () => {
  it('unita e quantita', () => {
    expect(parseIngredientLine('- 200 g di farina')).toMatchObject({ nome: 'farina', quantita: 200, unita: 'gr' });
    expect(parseIngredientLine('1/2 l latte')).toMatchObject({ nome: 'latte', quantita: 0.5, unita: 'lt' });
    expect(parseIngredientLine('2 uova')).toMatchObject({ nome: 'uova', quantita: 2, unita: 'num.' });
    expect(parseIngredientLine('1,5 dl panna')).toMatchObject({ quantita: 150, unita: 'ml' });
  });
  it('q.b.', () => {
    expect(parseIngredientLine('sale q.b.')).toMatchObject({ nome: 'sale', quantita: '' });
  });
});

describe('parseRecipeText', () => {
  it('con intestazioni', () => {
    const r = parseRecipeText('Torta\nPer 4 persone\nIngredienti\n200 g farina\n3 uova\nPreparazione\n1. Mescola\n2) Cuoci\nhttps://x.it/r');
    expect(r.titolo).toBe('Torta');
    expect(r.porzioni).toBe(4);
    expect(r.ingredienti).toHaveLength(2);
    expect(r.steps).toEqual(['Mescola', 'Cuoci']);
    expect(r.fonte).toBe('https://x.it/r');
  });
  it('senza intestazioni', () => {
    const r = parseRecipeText('Pasta\n- 100 g spaghetti\n- 2 pomodori\nCuocere la pasta in acqua salata per dieci minuti e poi scolare.');
    expect(r.ingredienti.map((i) => i.nome)).toEqual(['spaghetti', 'pomodori']);
    expect(r.steps).toHaveLength(1);
  });
});
