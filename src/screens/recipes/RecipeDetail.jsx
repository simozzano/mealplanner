import { useState, useEffect } from 'preact/hooks';
import { useApp } from '../../context.jsx';
import { formatQuantity } from '../../lib/recipes.js';
import { Loader } from '../../components/Loader.jsx';
import { TypeBadge } from './RecipeList.jsx';

export function RecipeDetail({ id, tipiPasto, onBack, onOpen, onEdit, onDeleted }) {
  const { source } = useApp();
  const [recipe, setRecipe] = useState(undefined); // undefined=loading, null=assente
  const [persone, setPersone] = useState(2);
  const [ings, setIngs] = useState([]); // ingredienti scalati sul numero di persone scelto
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    source.recipe(id)
      .then((r) => { setRecipe(r); setIngs(r.ingredienti); setPersone(r.porzioni); })
      .catch((e) => { setError(e.message); setRecipe(null); });
  }, [id]);

  // Le quantità per un numero di persone diverso da quello base sono calcolate dal server
  useEffect(() => {
    if (!recipe) return undefined;
    if (persone === recipe.porzioni) { setIngs(recipe.ingredienti); return undefined; }
    let stale = false;
    source.recipe(id, { persone })
      .then((r) => { if (!stale) setIngs(r.ingredienti); })
      .catch((e) => { if (!stale) setError(e.message); });
    return () => { stale = true; };
  }, [persone, recipe]);

  async function remove() {
    if (deleting || !confirm(`Eliminare "${recipe.titolo}"?`)) return;
    setDeleting(true);
    try { await source.deleteRecipe(id); await onDeleted(); } catch (e) { setError(e.message); setDeleting(false); }
  }

  if (recipe === undefined) return <p class="muted">Caricamento…</p>;
  if (!recipe) {
    return (<><button class="rc-btn" onClick={onBack}>← Ricette</button><p class="error">{error || 'Ricetta non trovata'}</p></>);
  }

  const steps = recipe.steps;
  const isUrl = /^https?:\/\//i.test(recipe.fonte || '');

  return (
    <>
      <Loader show={deleting} label="Eliminazione…" />
      <div class="rc-head">
        <button class="rc-btn" onClick={onBack}>← Ricette</button>
        <div class="rc-actions">
          <button class="rc-btn" onClick={onEdit}>Modifica</button>
          <button class="rc-btn rc-danger" onClick={remove}>Elimina</button>
        </div>
      </div>
      {recipe.foto && <img class="rc-cover" src={recipe.foto} alt="" />}
      <h1 class="rc-title">{recipe.titolo}</h1>
      {recipe.fonte && (
        <p class="muted rc-source">
          Fonte: {isUrl ? <a href={recipe.fonte} target="_blank" rel="noopener noreferrer">{recipe.fonte}</a> : recipe.fonte}
        </p>
      )}
      {recipe.base ? <span class="rc-badge rc-badge-base">Preparazione base</span> : <TypeBadge tipo={recipe.tipo} tipiPasto={tipiPasto} />}
      {error && <p class="error">{error}</p>}

      <h2>Ingredienti</h2>
      <div class="rc-persons">
        <span>{recipe.base ? 'Porzioni' : 'Persone'}</span>
        <button class="rc-btn" aria-label="Meno persone" onClick={() => setPersone(Math.max(1, persone - 1))}>−</button>
        <strong>{persone}</strong>
        <button class="rc-btn" aria-label="Più persone" onClick={() => setPersone(Math.min(50, persone + 1))}>+</button>
        {persone !== recipe.porzioni && (
          <button class="rc-btn-link" onClick={() => setPersone(recipe.porzioni)}>ricetta base: {recipe.porzioni}</button>
        )}
      </div>
      <ul class="rc-ings">
        {ings.map((i, k) => (
          <li key={k}>
            <span class="rc-qty">
              {i.preparazioneId
                ? (i.quantita === '' ? '' : `${formatQuantity(i.quantita, 'num.')} ${i.quantita === 1 ? 'dose' : 'dosi'}`)
                : formatQuantity(i.quantita, i.unita)}
            </span>
            <span>
              {i.preparazioneId
                ? <button type="button" class="rc-btn-link rc-prep-link" onClick={() => onOpen(i.preparazioneId)}>🥣 {i.nome}</button>
                : i.nome}
              {i.nota && <em class="muted"> ({i.nota})</em>}
            </span>
          </li>
        ))}
        {!ings.length && <li class="muted">Nessun ingrediente.</li>}
      </ul>

      {recipe.usedIn.length > 0 && (
        <>
          <h2>Usata in</h2>
          <ul class="rc-usages">
            {recipe.usedIn.map((u) => (
              <li key={u.id}><button type="button" class="rc-btn-link" onClick={() => onOpen(u.id)}>{u.base ? '🥣' : '🍽️'} {u.titolo}</button></li>
            ))}
          </ul>
        </>
      )}

      <h2>Procedimento</h2>
      <ol class="rc-steps">
        {steps.map((s, k) => (
          <li key={k}>
            <p>{s.testo}</p>
            {s.foto && <img class="rc-step-img" src={s.foto} alt="" loading="lazy" />}
          </li>
        ))}
        {!steps.length && <li class="muted">Nessun procedimento.</li>}
      </ol>
    </>
  );
}
