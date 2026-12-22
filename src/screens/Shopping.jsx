import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context.jsx';
import { Loader } from '../components/Loader.jsx';
import { ItemForm } from './shopping/ItemForm.jsx';
import { ItemInfo } from './shopping/ItemInfo.jsx';
import { formatQty, lookupEmoji } from '../lib/shopping.js';
import '../styles/shopping.css';

/**
 * Lista della spesa: ogni azione è salvata subito dal server (che unisce le voci e restituisce la lista
 * aggiornata, già raggruppata). La spunta "acquistato" è applicata subito anche in locale.
 */
export function Shopping() {
  const { source, settings } = useApp();
  const [view, setView] = useState(null); // { groups, boughtCount, markets, count }
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(undefined); // undefined chiuso, null nuova, oggetto = modifica
  const [groupBy, setGroupBy] = useState('categoria');
  const [market, setMarket] = useState('');
  const [query, setQuery] = useState('');
  const [suggest, setSuggest] = useState({ matches: [], past: [] });
  const [newItem, setNewItem] = useState({});
  const [saving, setSaving] = useState(false);
  const lock = useRef(false); // blocca invii ripetuti prima che lo stato si aggiorni
  const seq = useRef(0); // applica solo l'ultima risposta se ne arrivano più d'una
  const [info, setInfo] = useState(null); // { item, detail|null }

  const params = { groupBy, supermercato: market };

  async function apply(promise) {
    const n = ++seq.current;
    const v = await promise;
    if (n === seq.current) setView(v);
  }

  const load = () => apply(source.shopping(params)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [groupBy, market]);

  // Suggerimenti (voci già in lista e ingredienti usati in passato), con un piccolo ritardo mentre si digita
  useEffect(() => {
    if (!query.trim()) { setSuggest({ matches: [], past: [] }); return undefined; }
    let stale = false;
    const t = setTimeout(() => {
      source.suggest(query.trim()).then((r) => { if (!stale) setSuggest(r); }).catch(() => {});
    }, 200);
    return () => { stale = true; clearTimeout(t); };
  }, [query]);

  async function act(fn) {
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    setError('');
    try {
      await apply(fn());
    } catch (e) {
      setError(e.message);
      load();
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  const toggle = (r) => {
    const done = !r.acquistato;
    setView((v) => ({
      ...v,
      boughtCount: v.boughtCount + (done ? 1 : -1),
      groups: v.groups.map((g) => ({ ...g, items: g.items.map((i) => (i.id === r.id ? { ...i, acquistato: done } : i)) })),
    }));
    apply(source.editItem(r.id, { acquistato: done }, params)).catch((e) => { setError(e.message); load(); });
  };
  const remove = (r) => act(() => source.deleteItem(r.id, params));
  const clearBought = () => act(() => source.clearBought(params));

  const save = (data) => {
    const target = editing;
    setEditing(undefined);
    setNewItem({});
    act(() => (target ? source.editItem(target.id, data, params) : source.addItem(data, params)));
  };

  const openInfo = (item) => {
    setInfo({ item, detail: null });
    source.itemDetail(item.id)
      .then((detail) => setInfo((i) => (i && i.item === item ? { item, detail } : i)))
      .catch((e) => { setInfo(null); setError(e.message); });
  };

  if (!view) return <section><h1>Lista della Spesa</h1><p class="muted">{error || 'Caricamento…'}</p></section>;

  const groups = view.groups;
  const rows = groups.flatMap((g) => g.items);
  const { markets, boughtCount } = view;
  const q = query.trim();
  const catEmoji = (k) => settings.categorie.find((c) => c.nome === k)?.emoji || '';

  return (
    <section>
      <h1>Lista della Spesa</h1>
      <div class="sp-bar">
        <div class="sp-bar-row">
          <div class="sp-search">
            <input type="search" value={query} placeholder="Cerca o aggiungi ingrediente…" aria-label="Cerca ingrediente"
              onInput={(e) => setQuery(e.target.value)} />
            {q && (
              <ul class="sp-suggest">
                {suggest.matches.map((r) => (
                  <li key={r.id}>
                    <button onClick={() => { setEditing(r); setQuery(''); }}>
                      <span>{lookupEmoji(r.nome, r.categoria, settings)} {r.nome}</span>
                      <small>{formatQty(r.quantita, r.unita)}</small>
                    </button>
                  </li>
                ))}
                {suggest.past.map((h) => (
                  <li key={`past-${h.nome}`}>
                    <button onClick={() => { setNewItem(h); setEditing(null); setQuery(''); }}>
                      <span>{lookupEmoji(h.nome, h.categoria, settings)} {h.nome}</span>
                      <small>usato in passato</small>
                    </button>
                  </li>
                ))}
                <li>
                  <button class="sp-suggest-add" onClick={() => { setNewItem({ nome: q }); setEditing(null); setQuery(''); }}>
                    + Aggiungi «{q}»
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
            {g.items.map((r) => (
              <li class={`sp-item${r.acquistato ? ' done' : ''}`} key={r.id}>
                <input class="sp-check" type="checkbox" checked={r.acquistato} onChange={() => toggle(r)} aria-label="Acquistato" />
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
            ))}
          </ul>
        </div>
      ))}
      {editing !== undefined && (
        <ItemForm item={editing} initial={newItem} rows={rows} settings={settings} onSave={save} onCancel={() => { setEditing(undefined); setNewItem({}); }} />
      )}
      {info && <ItemInfo item={info.item} detail={info.detail} onClose={() => setInfo(null)} />}
      <Loader show={saving} />
    </section>
  );
}
