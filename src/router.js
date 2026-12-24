import { useState, useEffect } from 'preact/hooks';

// Voci della barra di navigazione
export const ROUTES = [
  { path: '/riepilogo', label: 'Riepilogo' },
  { path: '/piano', label: 'Piano' },
  { path: '/ricette', label: 'Ricette' },
  { path: '/spesa', label: 'Spesa' },
];
// Schermate raggiungibili ma fuori dalla barra
const HIDDEN = ['/impostazioni'];
export const DEFAULT_ROUTE = '/riepilogo';

const current = () => {
  const p = window.location.hash.replace(/^#/, '') || DEFAULT_ROUTE;
  return HIDDEN.includes(p) || ROUTES.some((r) => r.path === p) ? p : DEFAULT_ROUTE;
};

/** Router a hash minimale: restituisce il path corrente. */
export function useRoute() {
  const [path, setPath] = useState(current);
  useEffect(() => {
    const on = () => setPath(current());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return path;
}
