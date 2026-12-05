import { useEffect, useMemo, useState } from 'preact/hooks';
import { useApp } from '../context.jsx';
import { applyOps } from '../api/dataSource.js';
import { ItemForm } from './shopping/ItemForm.jsx';
import {
  addIngredients, groupItems, isBought, formatQty, lookupEmoji, planEdit, nameKey,
} from '../lib/shopping.js';
import '../styles/shopping.css';

export function Shopping() {
  const { source, settings } = useApp();
  const [base, setBase] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(undefined); // undefined chiuso, null nuova, oggetto = modifica
  const [groupBy, setGroupBy] = useState('categoria');
  const [market, setMarket] = useState('');
  // Modifiche locali non ancora salvate: spunte (id -> bool) ed eliminazioni (id)
  const [bought, setBought] = useState({});
  const [removed, setRemoved] = useState([]);
  const [saving, setSaving] = useState(false);

  const reload = () => source.list('shopping').then(setBase).catch((e) => setError(e.message));
  useEffect(() => { reload(); }, []);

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
        ...Object.entries(bought).filter(([id]) => !removed.includes(id))
          .map(([id, acquistato]) => ({ op: 'update', entity: 'shopping', id, data: { acquistato } })),
        ...removed.map((id) => ({ op: 'delete', entity: 'shopping', id })),
      ]);
      setBase(rows);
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
      await addIngredients(source, settings, [data], '');
    }
    setEditing(undefined);
  });

  if (!rows) return <section><h1>Lista della Spesa</h1><p class="muted">{error || 'Caricamento…'}</p></section>;

  const markets = [...new Set([...settings.supermercati.map((s) => s.nome), ...rows.map((r) => r.supermercato).filter(Boolean)])];
  const visible = market ? rows.filter((r) => nameKey(r.supermercato) === nameKey(market)) : rows;
  const groups = groupItems(visible, settings, groupBy);
  const boughtCount = rows.filter((r) => isBought(r.acquistato)).length;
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
          <button class="sp-btn-primary" onClick={() => setEditing(null)}>+ Aggiungi</button>
          <button disabled={!boughtCount} onClick={clearBought}>Svuota acquistati ({boughtCount})</button>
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
        <ItemForm item={editing} rows={rows} settings={settings} onSave={save} onCancel={() => setEditing(undefined)} />
      )}
    </section>
  );
}
