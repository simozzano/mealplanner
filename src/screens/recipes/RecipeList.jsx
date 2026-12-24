import { useState, useEffect } from 'preact/hooks';
import { useApp } from '../../context.jsx';
import { usePagedRecipes } from '../../components/usePagedRecipes.js';
import { RecipeSearch, EMPTY_SEARCH, matchLabel } from '../../components/RecipeSearch.jsx';
import '../../styles/summary.css';

export function TypeBadge({ tipo, tipiPasto }) {
  if (!tipo) return null;
  const t = (tipiPasto || []).find((x) => x.nome === tipo);
  return <span class="rc-badge" style={{ background: t?.colore || '#e5e7eb' }}>{tipo}</span>;
}

const svgProps = {
  viewBox: '0 0 24 24', width: 24, height: 24, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7,
  'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
};

export function RecipeList({ version, kind, onKind, tipiPasto, onOpen, onNew }) {
  const { source, settings } = useApp();
  const [search, setSearch] = useState(EMPTY_SEARCH);
  const [tipo, setTipo] = useState('');
  const [counts, setCounts] = useState({ ricette: null, base: null });
  const [choosing, setChoosing] = useState(false);
  const [filtering, setFiltering] = useState(false);

  const isBaseTab = kind === 'base';
  const byName = search.mode === 'nome';
  const q = byName ? search.q : '';
  const terms = byName ? [] : search.terms;

  // Totali nel sottotitolo (indipendenti dalla scheda e dai filtri)
  useEffect(() => {
    let stale = false;
    for (const k of ['ricette', 'base']) {
      source.recipes({ kind: k, limit: 1 })
        .then((p) => { if (!stale) setCounts((c) => ({ ...c, [k]: p.total })); })
        .catch(() => {});
    }
    return () => { stale = true; };
  }, [source, version]);

  // La ricerca (titolo, ingredienti, tipo) è fatta dal server, a pagine da 20
  const { items, total, error, loadingMore, hasMore, more } =
    usePagedRecipes(source, { kind, q, terms, tipo: isBaseTab ? '' : tipo }, version);

  const filtered = items || [];
  const pick = (base) => { setChoosing(false); onNew(base); };
  const chooseTipo = (t) => { setTipo(t); setFiltering(false); };

  const filterButton = !isBaseTab && (
    <button class={`rc-filter${tipo ? ' active' : ''}`} onClick={() => setFiltering(true)}
      aria-label={tipo ? `Filtro categoria: ${tipo}` : 'Filtra per categoria'}>
      <svg {...svgProps}><path d="M4 5h16l-6.2 7.4V19l-3.6-1.8v-4.8z" /></svg>
    </button>
  );
  const tipiOptions = [{ nome: '', label: 'Tutte' }, ...(tipiPasto || []).map((t) => ({ nome: t.nome, label: t.nome, colore: t.colore }))];

  return (
    <div class="rc-screen">
      <div class="rc-fixed">
        <div class="rc-head">
          <div>
            <h1 class="rc-h1">Ricettario</h1>
            <p class="rc-sub">
              Totale preparazioni base: {counts.base ?? '–'}<br />
              Totale ricette: {counts.ricette ?? '–'}
            </p>
          </div>
          <button class="rc-plus" onClick={() => setChoosing(true)} aria-label="Aggiungi">
            <svg {...svgProps} width="26" height="26"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
        <div class="rc-tabs" role="tablist">
          <button role="tab" aria-selected={!isBaseTab} class={!isBaseTab ? 'on' : ''} onClick={() => onKind('ricette')}>Ricette</button>
          <button role="tab" aria-selected={isBaseTab} class={isBaseTab ? 'on' : ''} onClick={() => onKind('base')}>Preparazioni base</button>
        </div>
        <RecipeSearch value={search} onChange={setSearch} suggestions={settings.ingredienti.map((i) => i.nome)} trailing={filterButton} />
      </div>

      <div class="rc-scroll">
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
        {hasMore && (
          <button class="rc-btn rc-more" disabled={loadingMore} onClick={more}>{loadingMore ? 'Caricamento…' : 'Carica altre'}</button>
        )}
        {items && filtered.length > 0 && <p class="muted rc-count">{filtered.length} di {total}</p>}
      </div>

      {filtering && (
        <div class="sm-overlay" onClick={(e) => e.target === e.currentTarget && setFiltering(false)}>
          <div class="sm-modal" role="dialog" aria-modal="true" aria-label="Filtra per categoria">
            <h2>Categoria</h2>
            <ul class="rc-tipi">
              {tipiOptions.map((t) => (
                <li key={t.nome || 'all'}>
                  <button class={tipo === t.nome ? 'on' : ''} onClick={() => chooseTipo(t.nome)}>
                    {t.colore && <span class="rc-tipo-dot" style={{ background: t.colore }} />}
                    <span>{t.label}</span>
                    {tipo === t.nome && <span class="rc-check" aria-hidden="true">✓</span>}
                  </button>
                </li>
              ))}
            </ul>
            <button class="sm-close" onClick={() => setFiltering(false)}>Chiudi</button>
          </div>
        </div>
      )}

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
    </div>
  );
}
