import { useState, useEffect, useRef } from 'preact/hooks';

/**
 * Ricerca ricette lato server a pagine: al cambio dei filtri riparte dalla prima pagina
 * (il testo digitato è ritardato di 250 ms), `more()` aggiunge la pagina successiva.
 * `reloadKey` forza il ricaricamento (es. dopo una modifica).
 */
export function usePagedRecipes(source, { kind = 'ricette', q = '', terms = [], tipo = '' }, reloadKey = 0) {
  const [items, setItems] = useState(null); // null = primo caricamento
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const gen = useRef(0);
  const filters = { kind, q, terms, tipo };
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  useEffect(() => {
    const mine = ++gen.current;
    setItems(null);
    setLoadingMore(false);
    const t = setTimeout(() => {
      source.recipes({ kind, q, terms, tipo, offset: 0 })
        .then((p) => { if (gen.current === mine) { setItems(p.items); setTotal(p.total); setError(''); } })
        .catch((e) => { if (gen.current === mine) { setItems([]); setTotal(0); setError(e.message); } });
    }, q ? 250 : 0);
    return () => { gen.current += 1; clearTimeout(t); };
  }, [source, reloadKey, kind, q, terms.join('|'), tipo]);

  const more = () => {
    if (!items || loadingMore || items.length >= total) return;
    const mine = gen.current;
    setLoadingMore(true);
    source.recipes({ ...filtersRef.current, offset: items.length })
      .then((p) => { if (gen.current === mine) { setItems((cur) => [...cur, ...p.items]); setTotal(p.total); } })
      .catch((e) => { if (gen.current === mine) setError(e.message); })
      .finally(() => { if (gen.current === mine) setLoadingMore(false); });
  };

  return { items, total, error, loadingMore, hasMore: !!items && items.length < total, more };
}
