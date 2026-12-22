import { useState, useEffect } from 'preact/hooks';
import { useApp } from '../../context.jsx';
import { UNITS, parseRecipeText } from '../../lib/recipes.js';
import { Loader } from '../../components/Loader.jsx';
import { PhotoInput } from './PhotoInput.jsx';

const emptyIng = () => ({ nome: '', quantita: '', unita: 'gr', nota: '' });
const emptyPrep = () => ({ prep: true, preparazioneId: '', nome: '', quantita: 1, unita: 'num.', nota: '' });
const emptyForm = (tipo, base) => ({
  base: Boolean(base), titolo: '', tipo: base ? '' : tipo || '', porzioni: 2, fonte: '', foto: '',
  ingredienti: [emptyIng()], steps: [{ testo: '', foto: '' }],
});

export function RecipeForm({ id, base, onCancel, onSaved }) {
  const { source, settings } = useApp();
  const [f, setF] = useState(() => emptyForm(settings.tipiPasto[0]?.nome, base));
  const [preps, setPreps] = useState([]); // preparazioni base selezionabili come ingrediente
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  useEffect(() => {
    source.allRecipes({ kind: 'base' }).then((r) => setPreps(r.map((x) => x.recipe))).catch(() => {});
  }, [source]);

  useEffect(() => {
    if (!id) return;
    source.recipe(id)
      .then((r) => {
        const steps = r.steps.map((s) => ({ testo: s.testo, foto: s.foto || '' }));
        setF({
          base: r.base, titolo: r.titolo, tipo: r.tipo, porzioni: r.porzioni, fonte: r.fonte || '', foto: r.foto || '',
          ingredienti: r.ingredienti.length ? r.ingredienti.map((i) => ({ ...i, prep: !!i.preparazioneId })) : [emptyIng()],
          steps: steps.length ? steps : [{ testo: '', foto: '' }],
        });
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  const set = (patch) => setF((p) => ({ ...p, ...patch }));
  const setIng = (k, patch) => set({ ingredienti: f.ingredienti.map((x, i) => (i === k ? { ...x, ...patch } : x)) });
  const setStep = (k, patch) => set({ steps: f.steps.map((x, i) => (i === k ? { ...x, ...patch } : x)) });
  const move = (arr, k, d) => {
    const n = [...arr]; const j = k + d;
    if (j < 0 || j >= n.length) return arr;
    [n[k], n[j]] = [n[j], n[k]];
    return n;
  };

  function applyPaste() {
    const p = parseRecipeText(pasteText);
    set({
      titolo: p.titolo || f.titolo,
      porzioni: p.porzioni || f.porzioni,
      fonte: p.fonte || f.fonte,
      ingredienti: p.ingredienti.length ? p.ingredienti : f.ingredienti,
      steps: p.steps.length ? p.steps.map((testo) => ({ testo, foto: '' })) : f.steps,
    });
    setPasteOpen(false);
    setPasteText('');
  }

  async function submit(e) {
    e.preventDefault();
    if (saving) return;
    if (!f.titolo.trim()) { setError('Il titolo è obbligatorio'); return; }
    setSaving(true); setError('');
    try {
      onSaved(await source.saveRecipe(id, f));
    } catch (x) {
      setError(x.message || 'Salvataggio non riuscito (spazio esaurito?)');
      setSaving(false);
    }
  }

  if (loading) return <p class="muted">Caricamento…</p>;

  return (
    <form class="rc-form" onSubmit={submit}>
      <Loader show={saving} />
      <div class="rc-head">
        <h1>{(id ? 'Modifica ' : 'Nuova ') + (f.base ? 'preparazione base' : 'ricetta')}</h1>
      </div>

      {!id && (
        <div class="rc-paste">
          <button type="button" class="rc-btn" onClick={() => setPasteOpen(!pasteOpen)}>📋 Incolla testo</button>
          {pasteOpen && (
            <>
              <textarea
                class="rc-input" rows="8" value={pasteText}
                placeholder={'Titolo\nIngredienti\n200 g farina\n2 uova\nProcedimento\n1. Mescola…'}
                onInput={(e) => setPasteText(e.currentTarget.value)}
              />
              <button type="button" class="rc-btn rc-primary" disabled={!pasteText.trim()} onClick={applyPaste}>
                Analizza e compila
              </button>
            </>
          )}
        </div>
      )}

      <label class="rc-field">Titolo
        <input class="rc-input" value={f.titolo} onInput={(e) => set({ titolo: e.currentTarget.value })} required />
      </label>
      <div class="rc-row" style={f.base ? { gridTemplateColumns: '1fr' } : undefined}>
        {!f.base && (
          <label class="rc-field">Tipo
            <select class="rc-input" value={f.tipo} onChange={(e) => set({ tipo: e.currentTarget.value })}>
              <option value="">—</option>
              {settings.tipiPasto.map((t) => <option key={t.nome} value={t.nome}>{t.nome}</option>)}
            </select>
          </label>
        )}
        <label class="rc-field">Porzioni base
          <input class="rc-input" type="number" min="1" max="50" value={f.porzioni}
            onInput={(e) => set({ porzioni: e.currentTarget.value })} />
        </label>
      </div>

      <div class="rc-field">Foto di copertina
        <PhotoInput value={f.foto} onChange={(foto) => set({ foto })} label="Aggiungi copertina" />
      </div>

      <h2>Ingredienti</h2>
      <datalist id="rc-ing-suggest">
        {settings.ingredienti.map((i) => <option key={i.nome} value={i.nome} />)}
      </datalist>
      {f.ingredienti.map((i, k) => (i.prep || i.preparazioneId) ? (
        <div class="rc-ing-row rc-ing-prep" key={k}>
          <select class="rc-input rc-ing-name" aria-label="Preparazione base" value={i.preparazioneId}
            onChange={(e) => {
              const p = preps.find((x) => String(x.id) === e.currentTarget.value);
              setIng(k, { preparazioneId: p ? String(p.id) : '', nome: p ? p.titolo : '' });
            }}>
            <option value="">Scegli la preparazione…</option>
            {preps.filter((p) => String(p.id) !== String(id)).map((p) => <option key={p.id} value={p.id}>{p.titolo}</option>)}
          </select>
          <input class="rc-input rc-ing-qty" type="number" step="any" min="0" inputMode="decimal" placeholder="Dosi"
            aria-label="Dosi" value={i.quantita} onInput={(e) => setIng(k, { quantita: e.currentTarget.value })} />
          <span class="rc-ing-unit rc-dose muted">dosi</span>
          <input class="rc-input rc-ing-note" placeholder="Nota" value={i.nota}
            onInput={(e) => setIng(k, { nota: e.currentTarget.value })} />
          <button type="button" class="rc-btn rc-danger" aria-label="Rimuovi preparazione"
            onClick={() => set({ ingredienti: f.ingredienti.filter((_, j) => j !== k) })}>✕</button>
        </div>
      ) : (
        <div class="rc-ing-row" key={k}>
          <input class="rc-input rc-ing-name" list="rc-ing-suggest" placeholder="Ingrediente" value={i.nome}
            onInput={(e) => setIng(k, { nome: e.currentTarget.value })} />
          <input class="rc-input rc-ing-qty" type="number" step="any" min="0" inputMode="decimal" placeholder="Qtà"
            value={i.quantita} onInput={(e) => setIng(k, { quantita: e.currentTarget.value })} />
          <select class="rc-input rc-ing-unit" value={i.unita} onChange={(e) => setIng(k, { unita: e.currentTarget.value })}>
            {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
          <input class="rc-input rc-ing-note" placeholder="Nota" value={i.nota}
            onInput={(e) => setIng(k, { nota: e.currentTarget.value })} />
          <button type="button" class="rc-btn rc-danger" aria-label="Rimuovi ingrediente"
            onClick={() => set({ ingredienti: f.ingredienti.filter((_, j) => j !== k) })}>✕</button>
        </div>
      ))}
      <div class="rc-actions">
        <button type="button" class="rc-btn" onClick={() => set({ ingredienti: [...f.ingredienti, emptyIng()] })}>+ Ingrediente</button>
        <button type="button" class="rc-btn" disabled={!preps.some((p) => String(p.id) !== String(id))}
          title={preps.some((p) => String(p.id) !== String(id)) ? '' : 'Nessuna preparazione base disponibile'}
          onClick={() => set({ ingredienti: [...f.ingredienti, emptyPrep()] })}>+ Preparazione base</button>
      </div>

      <h2>Procedimento</h2>
      {f.steps.map((s, k) => (
        <div class="rc-step-row" key={k}>
          <div class="rc-step-head">
            <strong>Step {k + 1}</strong>
            <span>
              <button type="button" class="rc-btn" aria-label="Su" onClick={() => set({ steps: move(f.steps, k, -1) })}>↑</button>
              <button type="button" class="rc-btn" aria-label="Giù" onClick={() => set({ steps: move(f.steps, k, 1) })}>↓</button>
              <button type="button" class="rc-btn rc-danger" aria-label="Rimuovi step"
                onClick={() => set({ steps: f.steps.filter((_, j) => j !== k) })}>✕</button>
            </span>
          </div>
          <textarea class="rc-input" rows="3" value={s.testo} onInput={(e) => setStep(k, { testo: e.currentTarget.value })} />
          <PhotoInput small value={s.foto} onChange={(foto) => setStep(k, { foto })} label="Foto step" />
        </div>
      ))}
      <button type="button" class="rc-btn" onClick={() => set({ steps: [...f.steps, { testo: '', foto: '' }] })}>+ Step</button>

      <label class="rc-field">Fonte / URL
        <input class="rc-input" value={f.fonte} onInput={(e) => set({ fonte: e.currentTarget.value })} />
      </label>

      {error && <p class="error">{error}</p>}
      <div class="rc-actions rc-sticky">
        <button type="button" class="rc-btn" onClick={onCancel} disabled={saving}>Annulla</button>
        <button type="submit" class="rc-btn rc-primary" disabled={saving}>{saving ? 'Salvo…' : 'Salva'}</button>
      </div>
    </form>
  );
}
