/**
 * Helper di interfaccia per la lista della spesa (formattazione, suggerimenti nel form).
 * L'unione delle voci, i contributi dei pasti e il raggruppamento vivono nel backend:
 * vedi server/domain/shopping.py e src/api/httpSource.js.
 */

export const UNITS =['gr', 'kg', 'ml', 'lt', 'num.'];
export const MANUALE = 'manuale';

const ALIASES = {
  g: 'gr', gr: 'gr', grammi: 'gr', grammo: 'gr',
  kg: 'kg', kilo: 'kg', kili: 'kg', chilo: 'kg',
  ml: 'ml', millilitri: 'ml',
  l: 'lt', lt: 'lt', litri: 'lt', litro: 'lt',
  'num.': 'num.', num: 'num.', n: 'num.', pz: 'num.', pezzi: 'num.', pezzo: 'num.', '': 'num.',
};

export function normalizeUnit(u) {
  const k = String(u ?? '').trim().toLowerCase();
  return ALIASES[k] ?? 'num.';
}

export const nameKey = (n) => String(n ?? '').trim().toLowerCase();
export const isBought = (v) => v === true || ['true', '1', 'si', 'sì', 'yes'].includes(String(v).trim().toLowerCase());
const round = (n) => Math.round(n * 1000) / 1000;
const num = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

/** Testo "1,5 kg" (>=1000 gr/ml mostrati in kg/lt). */
export function formatQty(quantita, unita) {
  let q = num(quantita);
  let u = normalizeUnit(unita);
  if (u === 'gr' && q >= 1000) { q /= 1000; u = 'kg'; }
  if (u === 'ml' && q >= 1000) { q /= 1000; u = 'lt'; }
  const s = String(round(q)).replace('.', ',');
  return u === 'num.' ? `${s}` : `${s} ${u}`;
}

/** Categoria nota per un nome (settings.ingredienti, poi voci già presenti). */
export function lookupCategoria(nome, settings, rows = []) {
  const k = nameKey(nome);
  if (!k) return '';
  const s = (settings?.ingredienti || []).find((i) => nameKey(i.nome) === k);
  if (s?.categoria) return s.categoria;
  const r = rows.find((x) => nameKey(x.nome) === k && x.categoria);
  return r ? r.categoria : '';
}

export function lookupEmoji(nome, categoria, settings) {
  const k = nameKey(nome);
  const i = (settings?.ingredienti || []).find((x) => nameKey(x.nome) === k);
  if (i?.emoji) return i.emoji;
  const c = (settings?.categorie || []).find((x) => x.nome === categoria);
  return c?.emoji || '🛒';
}

export const DEFAULT_CATEGORIA = 'Altro';
