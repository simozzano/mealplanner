import { useState, useEffect } from 'preact/hooks';
import { RecipeSearch, EMPTY_SEARCH, matchLabel } from '../../components/RecipeSearch.jsx';
import { formatQuantity } from '../../lib/recipes.js';
import { MEALS, DEFAULT_PERSONS, toISO } from '../../lib/planner.js';

/**
 * Flusso: cerca ricetta → visualizza → (scegli giorno/momento se non già noti) → conferma.
 * `preset` = { iso?, pasto? } con i valori già scelti.
 */
export function MealWizard({ source, settings, preset, busy, onConfirm, onClose }) {
  const [step, setStep] = useState('recipe'); // recipe | detail | when
  const [search, setSearch] = useState(EMPTY_SEARCH);
  const [items, setItems] = useState([]); // risultati della ricerca (server)
  const [error, setError] = useState('');
  const [recipe, setRecipe] = useState(null); // ricetta con ingredienti scalati e preparazioni espanse
  const [persone, setPersone] = useState(DEFAULT_PERSONS);
  const [iso, setIso] = useState(preset.iso || toISO(new Date()));
  const [pasto, setPasto] = useState(preset.pasto || 'pranzo');
  const known = Boolean(preset.iso && preset.pasto);
  const [skip, setSkip] = useState(new Set()); // indici degli ingredienti NON aggiunti alla spesa

  const q = search.mode === 'nome' ? search.q : '';
  const terms = search.mode === 'nome' ? [] : search.terms;
  useEffect(() => {
    let stale = false;
    const t = setTimeout(() => {
      source.recipes({ q, terms })
        .then((r) => { if (!stale) setItems(r); })
        .catch((e) => { if (!stale) setError(e.message); });
    }, q ? 250 : 0);
    return () => { stale = true; clearTimeout(t); };
  }, [source, q, terms.join('|')]);

  const [recipeId, setRecipeId] = useState(null);
  const open = (id) => { setRecipe(null); setRecipeId(id); setSkip(new Set()); setStep('detail'); };
  // Le quantità per il numero di persone scelto sono calcolate dal server
  useEffect(() => {
    if (recipeId === null) return undefined;
    let stale = false;
    source.recipe(recipeId, { persone, flatten: true })
      .then((r) => { if (!stale) setRecipe(r); })
      .catch((e) => { if (!stale) { setError(e.message); setStep('recipe'); } });
    return () => { stale = true; };
  }, [source, recipeId, persone]);
  const scaled = recipe ? recipe.ingredienti : [];
  const confirm = () => onConfirm({
    iso, pasto, ricettaId: recipe.id, persone, ingredienti: scaled.filter((_, n) => !skip.has(n)),
  });
  const toggle = (n) => setSkip((s) => { const t = new Set(s); if (!t.delete(n)) t.add(n); return t; });
  const allOn = skip.size === 0;
  const setAll = (on) => setSkip(on ? new Set() : new Set(scaled.map((_, n) => n)));
  const tipo = recipe && settings.tipiPasto.find((t) => t.nome === recipe.tipo);

  return (
    <div class="pl-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="pl-dialog" role="dialog" aria-modal="true">
        {step === 'recipe' && (
          <>
            <h2>Scegli la ricetta</h2>
            <RecipeSearch value={search} onChange={setSearch} suggestions={settings.ingredienti.map((i) => i.nome)} />
            {error && <p class="error">{error}</p>}
            <ul class="pl-recipes">
              {items.map((it) => {
                const r = it.recipe;
                const ml = matchLabel(it, search);
                return (
                  <li key={r.id}>
                    <button class="pl-recipe" onClick={() => open(r.id)}>
                      {r.foto ? <img class="pl-thumb" src={r.foto} alt="" /> : <span class="pl-thumb pl-thumb-empty">🍽️</span>}
                      <span class="pl-entry-text">
                        <span>{r.titolo}</span>
                        {ml && <span class="pl-entry-sub">{ml}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
              {!items.length && <li class="muted">Nessuna ricetta trovata</li>}
            </ul>
            <div class="pl-actions"><button onClick={onClose}>Annulla</button></div>
          </>
        )}

        {step === 'detail' && !recipe && <p class="muted">Caricamento…</p>}
        {step === 'detail' && recipe && (
          <>
            <h2>{recipe.titolo}</h2>
            {recipe.foto && <img class="pl-hero" src={recipe.foto} alt="" />}
            <div class="pl-meta">
              {tipo && <span class="rc-badge" style={{ background: tipo.colore }}>{tipo.nome}</span>}
              {recipe.fonte && <small class="muted">{recipe.fonte}</small>}
            </div>
            <div class="pl-stepper">
              <span>Persone</span>
              <button onClick={() => setPersone(Math.max(1, persone - 1))} aria-label="Meno persone">−</button>
              <strong>{persone}</strong>
              <button onClick={() => setPersone(persone + 1)} aria-label="Più persone">+</button>
            </div>
            <div class="pl-sub pl-ing-head">
              <span>Aggiungi alla spesa ({scaled.length - skip.size}/{scaled.length})</span>
              <button class="pl-link" onClick={() => setAll(!allOn)}>{allOn ? 'Deseleziona tutti' : 'Seleziona tutti'}</button>
            </div>
            <ul class="pl-ing-pick">
              {scaled.map((i, n) => (
                <li key={n}>
                  <label>
                    <input type="checkbox" checked={!skip.has(n)} onChange={() => toggle(n)} />
                    <span>{formatQuantity(i.quantita, i.unita)} {i.nome}{i.nota ? ` (${i.nota})` : ''}</span>
                  </label>
                </li>
              ))}
            </ul>
            <ol class="pl-steps">
              {recipe.steps.map((s, n) => <li key={n}>{s.testo}</li>)}
            </ol>
            <div class="pl-actions">
              <button onClick={() => setStep('recipe')} disabled={busy}>Indietro</button>
              {known ? (
                <button class="primary" disabled={busy} onClick={confirm}>Aggiungi al planner</button>
              ) : (
                <button class="primary" onClick={() => setStep('when')}>Scegli giorno</button>
              )}
            </div>
          </>
        )}

        {step === 'when' && recipe && (
          <>
            <h2>Quando?</h2>
            <label class="pl-field">Giorno
              <input type="date" value={iso} onInput={(e) => setIso(e.currentTarget.value)} />
            </label>
            <div class="pl-chips">
              {MEALS.map((m) => (
                <button key={m.key} class={pasto === m.key ? 'on' : ''} onClick={() => setPasto(m.key)}>{m.label}</button>
              ))}
            </div>
            <div class="pl-actions">
              <button onClick={() => setStep('detail')} disabled={busy}>Indietro</button>
              <button class="primary" disabled={busy || !iso} onClick={confirm}>Aggiungi al planner</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
