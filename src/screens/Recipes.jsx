import { useState } from 'preact/hooks';
import { useApp } from '../context.jsx';
import { RecipeList } from './recipes/RecipeList.jsx';
import { RecipeDetail } from './recipes/RecipeDetail.jsx';
import { RecipeForm } from './recipes/RecipeForm.jsx';
import '../styles/recipes.css';

// Navigazione interna (il router globale non supporta sotto-route):
// { mode: 'list' } | { mode: 'detail', id } | { mode: 'edit', id|null, base }
export function Recipes() {
  const { settings } = useApp();
  const [view, setView] = useState({ mode: 'list' });
  const [kind, setKind] = useState(() => {
    // il Riepilogo può aprire direttamente la scheda delle preparazioni base
    const k = sessionStorage.getItem('mp_recipes_kind');
    sessionStorage.removeItem('mp_recipes_kind');
    return k === 'base' ? 'base' : 'ricette';
  }); // scheda del ricettario: 'ricette' | 'base'
  const [version, setVersion] = useState(0); // cambia a ogni modifica: l'elenco si ricarica

  const go = (v) => { window.scrollTo(0, 0); setView(v); };
  const done = (next) => { setVersion((n) => n + 1); go(next); };

  return (
    <section class="rc">
      {view.mode === 'list' && (
        <RecipeList
          version={version}
          kind={kind}
          onKind={setKind}
          tipiPasto={settings.tipiPasto}
          onOpen={(id) => go({ mode: 'detail', id })}
          onNew={(base) => { setKind(base ? 'base' : 'ricette'); go({ mode: 'edit', id: null, base }); }}
        />
      )}
      {view.mode === 'detail' && (
        <RecipeDetail
          id={view.id}
          tipiPasto={settings.tipiPasto}
          onBack={() => go({ mode: 'list' })}
          onOpen={(id) => go({ mode: 'detail', id })}
          onEdit={() => go({ mode: 'edit', id: view.id })}
          onDeleted={() => done({ mode: 'list' })}
        />
      )}
      {view.mode === 'edit' && (
        <RecipeForm
          id={view.id}
          base={view.base}
          onCancel={() => go(view.id ? { mode: 'detail', id: view.id } : { mode: 'list' })}
          onSaved={(saved) => done({ mode: 'detail', id: saved.id })}
        />
      )}
    </section>
  );
}
