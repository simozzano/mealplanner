import { useEffect, useMemo, useState } from 'preact/hooks';
import { useApp } from '../context.jsx';
import { applyOps } from '../api/dataSource.js';
import { ItemForm } from './shopping/ItemForm.jsx';
import {
  addIngredients, groupItems, isBought, formatQty, lookupEmoji, planEdit, nameKey, planHistory, searchPast,
} from '../lib/shopping.js';
import '../styles/shopping.css';

export function Shopping() {
  const { source, settings } = useApp();
  const [base, setBase] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(undefined); // undefined chiuso, null nuova, oggetto = modifica
  const [groupBy, setGroupBy] = useState('categoria');
  const [market, setMarket] = useState('');
  const [query, setQuery] = useState('');
  const [newItem, setNewItem] = useState({});
  // Modifiche locali non ancora salvate: spunte (id -> bool) ed eliminazioni (id)
  const [bought, setBought] = useState({});
  const [removed, setRemoved] = useState([]);
  const [saving, setSaving] = useState(false);

  const reload = () => source.list('shopping').then(setBase).catch((e) => setError(e.message));
  const reloadHistory = () => source.list('history').then(setHistory).catch(() => {});
  useEffect(() => { reload(); reloadHistory(); }, []);

  const rows = useMemo(() => base && base
    .filter((r) => !removed.includes(r.id))
    .map((r) => (r.id in bought ? { ...r, acquistato: bought[r.id] } : r)), [base, bought, removed]);
  const pendingCount = Object.keys(bought).length + removed.length;

  useEffect(() => {
    if (!pendingCount) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pendingCount]);

  const run = async (fn) => {
    setError('');
    try { await fn(); await reload(); } catch (e) { setError(e.message); }
  };

  const toggle = (r) => {
    const orig = isBought(base.find((x) => x.id === r.id)?.acquistato);
    const next = !isBought(r.acquistato);
    setBought((b) => {
      const { [r.id]: _, ...rest } = b;
      return next === orig ? rest : { ...rest, [r.id]: next };
    });
  };
  const remove = (r) => setRemoved((l) => [...l, r.id]);
  const clearBought = () => setRemoved((l) => [...l, ...rows.filter((x) => isBought(x.acquistato)).map((x) => x.id)]);
  const discard = () => { setBought({}); setRemoved([]); };

  const commit = async () => {
    setSaving(true);
    setError('');
    try {
      await applyOps(source, [
        ...planHistory(history, base.filter((r) => removed.includes(r.id))),
        ...Object.entries(bought).filter(([id]) => !removed.includes(id))
          .map(([id, acquistato]) => ({ op: 'update', entity: 'shopping', id, data: { acquistato } })),
        ...removed.map((id) => ({ op: 'delete', entity: 'shopping', id })),
      ]);
      setBase(rows);
      reloadHistory();
      discard();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const save = (data) => run(async () => {
    if (editing) {
      const { id, ...rest } = planEdit(editing, data);
      await source.update('shopping', editing.id, rest);
    } else {
      await Promise.all([
        addIngredients(source, settings, [data], ''),
        applyOps(source, planHistory(history, [data])).then(reloadHistory),
      ]);
    }
    setEditing(undefined);
    setNewItem({});
  });

  if (!rows) return <section><h1>Lista della Spesa</h1><p class="muted">{error || 'Caricamento…'}</p></section>;

  const markets = [...new Set([...settings.supermercati.map((s) => s.nome), ...rows.map((r) => r.supermercato).filter(Boolean)])];
  const visible = market ? rows.filter((r) => nameKey(r.supermercato) === nameKey(market)) : rows;
  const groups = groupItems(visible, settings, groupBy);
  const boughtCount = rows.filter((r) => isBought(r.acquistato)).length;
  const q = nameKey(query);
  const matches = q ? rows.filter((r) => nameKey(r.nome).includes(q)).slice(0, 6) : [];
  const past = searchPast(query, settings, history, rows.map((r) => r.nome), 8 - matches.length);
  const catEmoji = (k) => settings.categorie.find((c) => c.nome === k)?.emoji || '';

  return (
    <section>
      <h1>Lista della Spesa</h1>
      {pendingCount > 0 && (
        <div class="sp-pending" role="status">
          <span>{pendingCount} {pendingCount === 1 ? 'modifica non salvata' : 'modifiche non salvate'}</span>
          <button disabled={saving} onClick={discard}>Annulla</button>
          <button class="sp-btn-primary" disabled={saving} onClick={commit}>{saving ? 'Salvataggio…' : 'Salva'}</button>
        </div>
      )}
      <div class="sp-bar">
        <div class="sp-bar-row">
          <div class="sp-search">
            <input type="search" value={query} placeholder="Cerca o aggiungi ingrediente…" aria-label="Cerca ingrediente"
              onInput={(e) => setQuery(e.target.value)} />
            {q && (
              <ul class="sp-suggest">
                {matches.map((r) => (
                  <li key={r.id}>
                    <button onClick={() => { setEditing(r); setQuery(''); }}>
                      <span>{lookupEmoji(r.nome, r.categoria, settings)} {r.nome}</span>
                      <small>{formatQty(r.quantita, r.unita)}</small>
                    </button>
                  </li>
                ))}
                {past.map((h) => (
                  <li key={`past-${h.nome}`}>
                    <button onClick={() => { setNewItem(h); setEditing(null); setQuery(''); }}>
                      <span>{lookupEmoji(h.nome, h.categoria, settings)} {h.nome}</span>
                      <small>usato in passato</small>
                    </button>
                  </li>
                ))}
                <li>
                  <button class="sp-suggest-add" onClick={() => { setNewItem({ nome: query.trim() }); setEditing(null); setQuery(''); }}>
                    + Aggiungi «{query.trim()}»
                  </button>
                </li>
              </ul>
            )}
          </div>
          <button class="sp-eraser" disabled={!boughtCount} onClick={clearBought}
            title="Rimuovi gli acquistati" aria-label={`Rimuovi gli acquistati (${boughtCount})`}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6"
              stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M7 21h12" />
              <path d="M5.5 14.5l8-8a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L11 20H8l-2.5-2.5a2 2 0 0 1 0-3z" />
              <path d="M9 11.5l5 5" />
            </svg>
            <span>({boughtCount})</span>
          </button>
        </div>
        <div class="sp-bar-row">
          <select value={groupBy} onChange={(e) => setGroupBy(e.target.value)} aria-label="Raggruppa per">
            <option value="categoria">Per categoria</option>
            <option value="supermercato">Per supermercato</option>
          </select>
          <select value={market} onChange={(e) => setMarket(e.target.value)} aria-label="Filtra supermercato">
            <option value="">Tutti i supermercati</option>
            {markets.map((m) => <option value={m}>{m}</option>)}
          </select>
        </div>
      </div>
      {error && <p class="error">{error}</p>}
      {!groups.length && <p class="muted">La lista è vuota.</p>}
      {groups.map((g) => (
        <div class="sp-group" key={g.key}>
          <h2>{groupBy === 'categoria' ? `${catEmoji(g.key)} ` : ''}{g.key}</h2>
          <ul class="sp-list">
            {g.items.map((r) => {
              const done = isBought(r.acquistato);
              return (
                <li class={`sp-item${done ? ' done' : ''}`} key={r.id}>
                  <input class="sp-check" type="checkbox" checked={done} onChange={() => toggle(r)} aria-label="Acquistato" />
                  <span class="sp-emoji">{lookupEmoji(r.nome, r.categoria, settings)}</span>
                  <button class="sp-main" onClick={() => setEditing(r)}>
                    <div class="sp-name">{r.nome}</div>
                    <div class="sp-sub">
                      {[r.nota, groupBy === 'categoria' ? r.supermercato : r.categoria].filter(Boolean).join(' · ')}
                    </div>
                  </button>
                  <span class="sp-qty">{formatQty(r.quantita, r.unita)}</span>
                  <button class="sp-del" onClick={() => remove(r)} aria-label="Elimina">🗑</button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {editing !== undefined && (
        <ItemForm item={editing} initial={newItem} rows={rows} settings={settings} onSave={save} onCancel={() => { setEditing(undefined); setNewItem({}); }} />
      )}
    </section>
  );
}
