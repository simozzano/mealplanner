import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context.jsx';
import { Loader } from '../components/Loader.jsx';
import { ItemForm } from './shopping/ItemForm.jsx';
import { ItemInfo } from './shopping/ItemInfo.jsx';
import { formatQty, lookupEmoji } from '../lib/shopping.js';
import '../styles/shopping.css';

const VIEW_KEY = 'mp_shopping_compact';
const PARAMS = { groupBy: 'nested' }; // supermercato -> categoria -> voci
const eachItem = (groups) => groups.flatMap((g) => g.categories.flatMap((c) => c.items));
const mapItems = (groups, fn) => groups.map((g) => ({ ...g, categories: g.categories.map((c) => ({ ...c, items: c.items.map(fn) })) }));

/**
 * Lista della spesa: ogni azione è salvata subito dal server (che unisce le voci e restituisce la lista
 * aggiornata, già raggruppata). La spunta "acquistato" è applicata subito anche in locale.
 */
export function Shopping() {
  const { source, settings } = useApp();
  const [view, setView] = useState(null); // { groups: [{key, categories: [{key, items}]}], boughtCount, count }
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(undefined); // undefined chiuso, null nuova, oggetto = modifica
  const [compact, setCompact] = useState(() => localStorage.getItem(VIEW_KEY) === '1'); // true = per categoria
  const [openCat, setOpenCat] = useState(null); // { market, cat } con la modale dei prodotti aperta
  const [query, setQuery] = useState('');
  const [suggest, setSuggest] = useState({ matches: [], past: [] });
  const [newItem, setNewItem] = useState({});
  const [saving, setSaving] = useState(false);
  const lock = useRef(false); // blocca invii ripetuti prima che lo stato si aggiorni
  const seq = useRef(0); // applica solo l'ultima risposta se ne arrivano più d'una
  const [info, setInfo] = useState(null); // { item, detail|null }

  async function apply(promise) {
    const n = ++seq.current;
    const v = await promise;
    if (n === seq.current) setView(v);
  }

  const load = () => apply(source.shopping(PARAMS)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const setMode = (isCompact) => {
    setCompact(isCompact);
    try { localStorage.setItem(VIEW_KEY, isCompact ? '1' : '0'); } catch { /* storage non disponibile */ }
  };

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
      groups: mapItems(v.groups, (i) => (i.id === r.id ? { ...i, acquistato: done } : i)),
    }));
    apply(source.editItem(r.id, { acquistato: done }, PARAMS)).catch((e) => { setError(e.message); load(); });
  };
  const remove = (r) => act(() => source.deleteItem(r.id, PARAMS));
  const clearBought = () => act(() => source.clearBought(PARAMS));

  const save = (data) => {
    const target = editing;
    setEditing(undefined);
    setNewItem({});
    act(() => (target ? source.editItem(target.id, data, PARAMS) : source.addItem(data, PARAMS)));
  };

  const openInfo = (item) => {
    setInfo({ item, detail: null });
    source.itemDetail(item.id)
      .then((detail) => setInfo((i) => (i && i.item === item ? { item, detail } : i)))
      .catch((e) => { setInfo(null); setError(e.message); });
  };

  const groups = view?.groups || [];
  const openGroup = openCat && groups.find((g) => g.key === openCat.market)?.categories.find((c) => c.key === openCat.cat);
  // Se la categoria aperta non ha più voci (eliminate/rimosse) la modale si chiude
  useEffect(() => { if (view && openCat && !openGroup) setOpenCat(null); }, [view]);

  const title = <h1 class="sp-h1">Lista della Spesa</h1>;
  if (!view) return <section>{title}<p class="muted">{error || 'Caricamento…'}</p></section>;

  const rows = eachItem(groups);
  const { boughtCount } = view;
  const inCart = view.count - boughtCount;
  const q = query.trim();
  const catEmoji = (k) => settings.categorie.find((c) => c.nome === k)?.emoji || '';

  const renderItem = (r) => (
    <li class={`sp-item${r.acquistato ? ' done' : ''}`} key={r.id}>
      <input class="sp-check" type="checkbox" checked={r.acquistato} onChange={() => toggle(r)} aria-label="Acquistato" />
      <span class="sp-emoji">{lookupEmoji(r.nome, r.categoria, settings)}</span>
      <button class="sp-main" onClick={() => setEditing(r)}>
        <div class="sp-name">{r.nome}</div>
        {r.nota && <div class="sp-sub">{r.nota}</div>}
      </button>
      <span class="sp-qty">{formatQty(r.quantita, r.unita)}</span>
      <button class="sp-info" onClick={() => openInfo(r)} aria-label="Da quali pasti proviene" title="Da quali pasti proviene">i</button>
      <button class="sp-del" onClick={() => remove(r)} aria-label="Elimina">🗑</button>
    </li>
  );

  return (
    <section class="sp-screen">
      <div class="sp-fixed">
        <div class="sp-head">
          <div>
            {title}
            <p class="sp-sub-title">Hai {inCart} {inCart === 1 ? 'elemento' : 'elementi'} nel carrello della spesa</p>
          </div>
          <button class="sp-plus" onClick={() => { setNewItem({}); setEditing(null); }} aria-label="Aggiungi elemento">
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7"
              stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
        <div class="sp-bar">
          <div class="sp-bar-row sp-toolbar">
            <label class="rs-switch">
              <span class={!compact ? 'on' : ''}>Per prodotto</span>
              <input type="checkbox" role="switch" checked={compact} onChange={(e) => setMode(e.currentTarget.checked)} />
              <span class="rs-slider" aria-hidden="true" />
              <span class={compact ? 'on' : ''}>Per categoria</span>
            </label>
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
          </div>
        </div>
      </div>

      <div class="sp-scroll">
        {error && <p class="error">{error}</p>}
        {!groups.length && <p class="muted">La lista è vuota.</p>}
        {groups.map((g) => (
          <div class="sp-market" key={g.key}>
            <h2 class="sp-market-name">{g.key}</h2>
            {compact ? (
              <ul class="sp-cats">
                {g.categories.map((c) => {
                  const pending = c.items.filter((i) => !i.acquistato).length;
                  return (
                    <li key={c.key}>
                      <button class="sp-cat" onClick={() => setOpenCat({ market: g.key, cat: c.key })}>
                        <span class="sp-cat-name">{catEmoji(c.key)} {c.key}</span>
                        <span class={`sp-cat-count${pending ? '' : ' none'}`}>{pending || '✓'}</span>
                        <span class="sp-chev" aria-hidden="true">›</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              g.categories.map((c) => (
                <div class="sp-group" key={c.key}>
                  <h3>{catEmoji(c.key)} {c.key}</h3>
                  <ul class="sp-list">{c.items.map(renderItem)}</ul>
                </div>
              ))
            )}
          </div>
        ))}
      </div>

      {openGroup && (
        <div class="sp-overlay" onClick={(e) => e.target === e.currentTarget && setOpenCat(null)}>
          <div class="sp-dialog" role="dialog" aria-modal="true" aria-label={`Prodotti: ${openCat.cat}`}>
            <h2>{catEmoji(openCat.cat)} {openCat.cat}</h2>
            <p class="muted sp-dialog-sub">{openCat.market}</p>
            <ul class="sp-list">{openGroup.items.map(renderItem)}</ul>
            <div class="sp-actions"><button onClick={() => setOpenCat(null)}>Chiudi</button></div>
          </div>
        </div>
      )}
      {editing !== undefined && (
        <ItemForm item={editing} initial={newItem} rows={rows} settings={settings} onSave={save} onCancel={() => { setEditing(undefined); setNewItem({}); }} />
      )}
      {info && <ItemInfo item={info.item} detail={info.detail} onClose={() => setInfo(null)} />}
      <Loader show={saving} />
    </section>
  );
}
