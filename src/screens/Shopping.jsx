import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useApp } from '../context.jsx';
import { applyOps } from '../api/dataSource.js';
import { Loader } from '../components/Loader.jsx';
import { ItemForm } from './shopping/ItemForm.jsx';
import { ItemInfo } from './shopping/ItemInfo.jsx';
import { getRecipeList } from '../lib/recipes.js';
import {
  addToDraft, diffRows, groupItems, isBought, formatQty, lookupEmoji, planEdit, nameKey, planHistory, searchPast,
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
  // Copia di lavoro: tutte le modifiche (spunte, eliminazioni, aggiunte, modifiche) restano qui
  // finché non si preme Salva. `base` è lo stato del foglio.
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false); // blocca invii ripetuti prima che lo stato si aggiorni
  const tmpN = useRef(0);
  const [info, setInfo] = useState(null); // { item, planner|null }
  const recipesRef = useRef(null);

  // Planner e ricette si caricano solo quando serve (pulsante i)
  const openInfo = async (item) => {
    setInfo({ item, planner: null, recipes: recipesRef.current });
    try {
      const [planner, recipes] = await Promise.all([
        source.list('planner'),
        recipesRef.current || getRecipeList(source),
      ]);
      recipesRef.current = recipes;
      setInfo((i) => (i && i.item === item ? { item, planner, recipes } : i));
    } catch (e) {
      setInfo(null);
      setError(e.message);
    }
  };

  const load = () => source.list('shopping').then((r) => { setBase(r); setDraft(r); }).catch((e) => setError(e.message));
  const reloadHistory = () => source.list('history').then(setHistory).catch(() => {});
  useEffect(() => { load(); reloadHistory(); }, []);

  const rows = draft;
  const diff = useMemo(() => (base && draft ? diffRows(base, draft) : null), [base, draft]);
  const pendingCount = diff ? diff.creates.length + diff.updates.length + diff.deletes.length : 0;

  useEffect(() => {
    if (!pendingCount) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pendingCount]);

  const patch = (id, fields) => setDraft((d) => d.map((r) => (r.id === id ? { ...r, ...fields } : r)));
  const toggle = (r) => patch(r.id, { acquistato: !isBought(r.acquistato) });
  const remove = (r) => setDraft((d) => d.filter((x) => x.id !== r.id));
  const clearBought = () => setDraft((d) => d.filter((x) => !isBought(x.acquistato)));
  const discard = () => setDraft(base);

  const commit = async () => {
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    setError('');
    try {
      const removedRows = base.filter((r) => diff.deletes.includes(r.id));
      const addedRows = draft.filter((r) => r._new);
      await applyOps(source, [
        ...planHistory(history, [...removedRows, ...addedRows]),
        ...diff.updates.map((u) => ({ op: 'update', entity: 'shopping', id: u.id, data: u.data })),
        ...diff.deletes.map((id) => ({ op: 'delete', entity: 'shopping', id })),
        ...diff.creates.map((c) => ({ op: 'create', entity: 'shopping', data: c.data })),
      ]);
      await Promise.all([load(), reloadHistory()]); // ricarica per avere gli id assegnati dal foglio
    } catch (e) {
      setError(e.message);
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  // Aggiunta/modifica dalla modale: solo copia locale, nessuna scrittura sul foglio
  const save = (data) => {
    if (editing) {
      const { id, ...rest } = planEdit(editing, data);
      patch(editing.id, rest);
    } else {
      setDraft((d) => addToDraft(d, settings, data, () => `new-${Date.now()}-${++tmpN.current}`));
    }
    setEditing(undefined);
    setNewItem({});
  };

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
                  <button class="sp-info" onClick={() => openInfo(r)} aria-label="Da quali pasti proviene" title="Da quali pasti proviene">i</button>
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
      {info && <ItemInfo item={info.item} planner={info.planner} recipes={info.recipes} onClose={() => setInfo(null)} />}
      <Loader show={saving} />
    </section>
  );
}
