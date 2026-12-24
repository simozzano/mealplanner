import { request } from './auth.js';

const qs = (params) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const PAGE_SIZE = 20;

/**
 * Client del backend (la logica di ricette, planner e spesa vive sul server).
 * `onUnauthorized` viene chiamata se il server risponde 401 (sessione scaduta o revocata).
 *
 * Ricette:  recipes({kind,q,terms,tipo,limit,offset}) | allRecipes(opts) | recipe(id,{persone,flatten}) | saveRecipe(id|null,body) | deleteRecipe(id)
 * Planner:  planner(from,to) | addMeal(body) | updateMeal(id,body) | removeMeal(id) | setSkipped(iso,bool)
 * Spesa:    shopping(view) | addItem(item,view) | editItem(id,patch,view) | deleteItem(id,view) | clearBought(view)   (view.groupBy: categoria | supermercato | nested)
 *           itemDetail(id) | suggest(q);  view = { groupBy, supermercato }
 */
export function createHttpSource(token, { onUnauthorized } = {}) {
  async function call(method, path, body) {
    try {
      return await request(method, path, { token, body });
    } catch (e) {
      if (e.status === 401) onUnauthorized?.();
      throw e;
    }
  }
  const id = encodeURIComponent;
  const recipes = ({ kind = 'ricette', q = '', terms = [], tipo = '', limit = PAGE_SIZE, offset = 0 } = {}) =>
    call('GET', `/api/recipes${qs({ kind, q, ingredienti: terms.join(','), tipo, limit, offset })}`);

  return {
    name: 'http',
    loadSettings: () => call('GET', '/api/settings'),
    people: () => call('GET', '/api/people'),
    /** Preferenze dell'utente: { theme?, giorniVisibili?, pastiPianificati? } */
    savePerson: (pid, patch) => call('PATCH', `/api/people/${id(pid)}`, patch),
    /** Carica un dataURL e restituisce l'URL pubblico della foto. */
    uploadPhoto: (dataUrl) => call('POST', '/api/photos', { dataUrl }).then((r) => r.url),

    // Una pagina: { items, total, limit, offset }
    recipes,
    /** Tutte le pagine (per i selettori che non possono essere paginati). */
    allRecipes: async (opts = {}) => {
      const out = [];
      for (;;) {
        const page = await recipes({ ...opts, limit: 100, offset: out.length });
        out.push(...page.items);
        if (!page.items.length || out.length >= page.total) return out;
      }
    },
    recipe: (rid, { persone, flatten } = {}) =>
      call('GET', `/api/recipes/${id(rid)}${qs({ persone, flatten: flatten ? 'true' : '' })}`),
    saveRecipe: (rid, body) => (rid ? call('PUT', `/api/recipes/${id(rid)}`, body) : call('POST', '/api/recipes', body)),
    deleteRecipe: (rid) => call('DELETE', `/api/recipes/${id(rid)}`).then(() => undefined),

    planner: (from, to) => call('GET', `/api/planner${qs({ from, to })}`),
    addMeal: (body) => call('POST', '/api/planner/meals', body),
    updateMeal: (mid, body) => call('PUT', `/api/planner/meals/${id(mid)}`, body),
    removeMeal: (mid) => call('DELETE', `/api/planner/meals/${id(mid)}`).then(() => undefined),
    setSkipped: (iso, skipped) => call('PUT', `/api/planner/days/${id(iso)}/skipped`, { skipped }).then(() => undefined),

    shopping: (v = {}) => call('GET', `/api/shopping${qs(v)}`),
    addItem: (item, v = {}) => call('POST', `/api/shopping/items${qs(v)}`, item),
    editItem: (iid, patch, v = {}) => call('PATCH', `/api/shopping/items/${id(iid)}${qs(v)}`, patch),
    deleteItem: (iid, v = {}) => call('DELETE', `/api/shopping/items/${id(iid)}${qs(v)}`),
    clearBought: (v = {}) => call('POST', `/api/shopping/clear-bought${qs(v)}`),
    itemDetail: (iid) => call('GET', `/api/shopping/items/${id(iid)}`),
    suggest: (q) => call('GET', `/api/shopping/suggest${qs({ q })}`),
  };
}
