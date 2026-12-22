import { useState, useEffect } from 'preact/hooks';
import { useApp } from '../../context.jsx';
import { RecipeSearch, EMPTY_SEARCH, matchLabel } from '../../components/RecipeSearch.jsx';

export function TypeBadge({ tipo, tipiPasto }) {
  if (!tipo) return null;
  const t = (tipiPasto || []).find((x) => x.nome === tipo);
  return <span class="rc-badge" style={{ background: t?.colore || '#e5e7eb' }}>{tipo}</span>;
}

export function RecipeList({ version, kind, onKind, tipiPasto, onOpen, onNew }) {
  const { source, settings } = useApp();
  const [search, setSearch] = useState(EMPTY_SEARCH);
  const [tipo, setTipo] = useState('');
  const [items, setItems] = useState(null); // null = caricamento
  const [error, setError] = useState('');
  const [choosing, setChoosing] = useState(false);

  const isBaseTab = kind === 'base';
  const byName = search.mode === 'nome';
  const q = byName ? search.q : '';
  const terms = byName ? [] : search.terms;

  // La ricerca (titolo, ingredienti, tipo) è fatta dal server; il testo digitato è ritardato di 250 ms
  useEffect(() => {
    let stale = false;
    const t = setTimeout(() => {
      source.recipes({ kind, q, terms, tipo: isBaseTab ? '' : tipo })
        .then((r) => { if (!stale) { setItems(r); setError(''); } })
        .catch((e) => { if (!stale) setError(e.message); });
    }, q ? 250 : 0);
    return () => { stale = true; clearTimeout(t); };
  }, [source, version, kind, q, terms.join('|'), tipo]);

  const filtered = items || [];

  const pick = (base) => { setChoosing(false); onNew(base); };

  return (
    <>
      <div class="rc-head">
        <h1>{isBaseTab ? 'Preparazioni base' : 'Ricette'}{items ? ` (${filtered.length})` : ''}</h1>
        <button class="rc-btn rc-primary" onClick={() => setChoosing(true)}>+ Nuova</button>
      </div>
      <div class="rc-tabs" role="tablist">
        <button role="tab" aria-selected={!isBaseTab} class={!isBaseTab ? 'on' : ''} onClick={() => onKind('ricette')}>Ricette</button>
        <button role="tab" aria-selected={isBaseTab} class={isBaseTab ? 'on' : ''} onClick={() => onKind('base')}>Preparazioni base</button>
      </div>
      <RecipeSearch value={search} onChange={setSearch} suggestions={settings.ingredienti.map((i) => i.nome)} />
      {!isBaseTab && (
        <div class="rc-filters">
          <button class={`rc-chip ${!tipo ? 'on' : ''}`} onClick={() => setTipo('')}>Tutte</button>
          {(tipiPasto || []).map((t) => (
            <button
              key={t.nome}
              class={`rc-chip ${tipo === t.nome ? 'on' : ''}`}
              style={tipo === t.nome ? { background: t.colore, borderColor: t.colore } : { borderColor: t.colore }}
              onClick={() => setTipo(tipo === t.nome ? '' : t.nome)}
            >
              {t.nome}
            </button>
          ))}
        </div>
      )}
      {error && <p class="error">{error}</p>}
      {items === null && !error && <p class="muted">Caricamento…</p>}
      {items && !filtered.length && <p class="muted">{isBaseTab ? 'Nessuna preparazione base trovata.' : 'Nessuna ricetta trovata.'}</p>}
      <ul class="rc-list">
        {filtered.map((item) => {
          const r = item.recipe;
          const ml = matchLabel(item, search);
          return (
            <li key={r.id}>
              <button class="rc-card" onClick={() => onOpen(r.id)}>
                <div class="rc-thumb">
                  {r.foto ? <img src={r.foto} alt="" loading="lazy" /> : <span>{isBaseTab ? '🥣' : '🍽️'}</span>}
                </div>
                <div class="rc-card-body">
                  <strong>{r.titolo}</strong>
                  <TypeBadge tipo={r.tipo} tipiPasto={tipiPasto} />
                  {r.fonte && <small class="rc-card-src">{r.fonte}</small>}
                  {ml && <small class="rc-card-src">{ml}</small>}
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      {choosing && (
        <div class="rc-overlay" onClick={() => setChoosing(false)}>
          <div class="rc-choose" role="dialog" aria-label="Cosa vuoi aggiungere?" onClick={(e) => e.stopPropagation()}>
            <h2>Cosa vuoi aggiungere?</h2>
            <button class="rc-btn rc-primary" onClick={() => pick(false)}>🍽️ Ricetta</button>
            <button class="rc-btn rc-primary" onClick={() => pick(true)}>🥣 Preparazione base</button>
            <small class="muted">Una preparazione base (es. ragù, besciamella) si salva a parte e si usa come ingrediente nelle ricette.</small>
            <button class="rc-btn" onClick={() => setChoosing(false)}>Annulla</button>
          </div>
        </div>
      )}
    </>
  );
}
