import { useState, useEffect, useRef } from 'preact/hooks';
import { useApp } from '../context.jsx';
import { Loader } from '../components/Loader.jsx';
import { applyTheme, normalizeTheme } from '../theme.js';
import '../styles/settings.css';

const THEMES = [
  { key: 'light', label: '☀️ Chiaro' },
  { key: 'dark', label: '🌙 Scuro' },
];

export function Settings() {
  const { person, people, switchPerson, saveTheme, logout } = useApp();
  const saved = normalizeTheme(person?.theme ?? document.documentElement.dataset.theme);
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const savedRef = useRef(saved);
  savedRef.current = saved;

  // Uscendo dalla schermata senza salvare, l'anteprima viene annullata
  useEffect(() => () => applyTheme(savedRef.current), []);

  const pick = (t) => { setDraft(t); applyTheme(t); };
  const cancel = () => pick(saved);
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await saveTheme(draft); } catch (e) { setError(e.message || 'Errore'); } finally { setBusy(false); }
  };

  return (
    <section class="st">
      <a class="st-back" href="#/riepilogo">‹ Riepilogo</a>
      <h1>Impostazioni</h1>
      {person && <p class="muted">Utente: <strong>{person.persona}</strong></p>}

      <h2>Tema</h2>
      <div class="st-themes" role="radiogroup" aria-label="Tema">
        {THEMES.map((t) => (
          <button key={t.key} role="radio" aria-checked={draft === t.key} class={draft === t.key ? 'on' : ''}
            disabled={busy} onClick={() => pick(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {error && <p class="error">{error}</p>}
      {draft !== saved && (
        <div class="st-actions">
          <button disabled={busy} onClick={cancel}>Annulla</button>
          <button class="primary" disabled={busy} onClick={save}>{busy ? 'Salvataggio…' : 'Salva'}</button>
        </div>
      )}

      {people.length > 1 && (
        <>
          <h2>Utente</h2>
          <button class="st-switch" onClick={switchPerson}>Cambia utente</button>
        </>
      )}
      <h2>Account</h2>
      <button class="st-switch" onClick={logout}>Esci</button>
      <Loader show={busy} />
    </section>
  );
}
