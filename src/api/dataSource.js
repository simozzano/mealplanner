/**
 * Interfaccia DataSource (implementata da mockSource.js e gasSource.js).
 *
 *   list(entity)                -> Promise<Array<object>>
 *   create(entity, data)        -> Promise<object>   (assegna `id` se manca)
 *   update(entity, id, data)    -> Promise<object>   (merge dei campi)
 *   delete(entity, id)          -> Promise<void>
 *   loadSettings()              -> Promise<Settings>
 *   batch(ops)                  -> Promise<Array>    (opzionale; vedi applyOps)
 *     ops = [{ op: 'create'|'update'|'delete', entity, id?, data? }]
 *
 * Settings = {
 *   categorie:    [{ nome, emoji }],
 *   ingredienti:  [{ nome, categoria, emoji }],
 *   supermercati: [{ nome }],
 *   tipiPasto:    [{ nome, colore }],
 * }
 *
 * Una riga = un oggetto con le intestazioni del foglio come chiavi.
 */

// Entità -> nome del foglio
export const ENTITIES = {
  recipes: 'Ricette',
  recipeIngredients: 'Ingredienti_Ricetta',
  shopping: 'Spesa',
  planner: 'Planner',
  history: 'Storico_Ingredienti',
  appSettings: 'Impostazioni_App',
};

export function sheetOf(entity) {
  const s = ENTITIES[entity];
  if (!s) throw new Error(`Entità sconosciuta: ${entity}`);
  return s;
}

/** Esegue le operazioni una dopo l'altra con i metodi base (fallback di batch). */
export async function applyOpsSequential(source, ops) {
  const out = [];
  for (const o of ops) {
    if (o.op === 'create') out.push(await source.create(o.entity, o.data));
    else if (o.op === 'update') out.push(await source.update(o.entity, o.id, o.data));
    else if (o.op === 'delete') { await source.delete(o.entity, o.id); out.push(null); }
    else throw new Error(`Operazione sconosciuta: ${o.op}`);
  }
  return out;
}

/** Applica più scritture in un'unica richiesta se la source supporta `batch`. */
export const applyOps = (source, ops) =>
  !ops.length ? Promise.resolve([]) : source.batch ? source.batch(ops) : applyOpsSequential(source, ops);

export const newId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
