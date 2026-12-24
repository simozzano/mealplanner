import { useState, useEffect, useRef } from 'preact/hooks';
import { useApp } from '../context.jsx';
import { Loader } from '../components/Loader.jsx';
import { applyTheme, normalizeTheme } from '../theme.js';
import { MEALS, DAY_OPTIONS, planPrefs } from '../lib/planner.js';
import '../styles/settings.css';

const THEMES = [
  { key: 'light', label: '☀️ Chiaro' },
  { key: 'dark', label: '🌙 Scuro' },
];
const ORDER = MEALS.map((m) => m.key);

const icon = (children) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{children}</svg>
);

/**
 * Impostazioni utente, mostrate in una modale (apribile dal Riepilogo). Le modifiche restano in bozza:
 * si salvano solo con la spunta, che compare quando qualcosa è cambiato; la X chiude scartandole.
 */
export function Settings({ onClose }) {
  const { person, people, switchPerson, savePrefs, logout } = useApp();
  const savedTheme = normalizeTheme(person?.theme ?? document.documentElement.dataset.theme);
  const prefs = planPrefs(person);
  const [theme, setTheme] = useState(savedTheme);
  const [days, setDays] = useState(prefs.days);
  const [meals, setMeals] = useState(prefs.meals);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const savedRef = useRef(savedTheme);
  savedRef.current = savedTheme;

  // Chiudendo senza salvare, l'anteprima del tema viene annullata
  useEffect(() => () => applyTheme(savedRef.current), []);

  const sameMeals = (a, b) => a.length === b.length && a.every((k) => b.includes(k));
  const changed = {
    theme: theme !== savedTheme,
    days: days !== prefs.days,
    meals: !sameMeals(meals, prefs.meals),
  };
  const dirty = changed.theme || (person && (changed.days || changed.meals));

  const pickTheme = (t) => { setTheme(t); applyTheme(t); };
  const toggleMeal = (key) => {
    const next = meals.includes(key) ? meals.filter((k) => k !== key) : [...meals, key];
    if (next.length) setMeals(ORDER.filter((k) => next.includes(k)));
  };

  const save = async () => {
    if (busy || !dirty) return;
    setBusy(true);
    setError('');
    try {
      if (changed.theme) applyTheme(theme);
      if (person) {
        const patch = {};
        if (changed.theme) patch.theme = theme;
        if (changed.days) patch.giorniVisibili = days;
        if (changed.meals) patch.pastiPianificati = meals;
        if (Object.keys(patch).length) await savePrefs(patch);
      }
      onClose();
    } catch (e) {
      setError(e.message || 'Errore');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="st-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section class="st st-sheet" role="dialog" aria-modal="true" aria-label="Impostazioni">
        <div class="st-head">
          <div>
            <h1>Impostazioni</h1>
            {person && <p class="muted st-user">Utente: <strong>{person.persona}</strong></p>}
          </div>
          <div class="st-head-actions">
            {dirty && (
              <button class="st-round st-save" onClick={save} disabled={busy} aria-label="Salva le impostazioni">
                {icon(<path d="M5 12.5l4.5 4.5L19 7.5" />)}
              </button>
            )}
            <button class="st-round" onClick={onClose} aria-label="Chiudi">{icon(<path d="M6 6l12 12M18 6L6 18" />)}</button>
          </div>
        </div>

        <div class="st-body">
          {error && <p class="error">{error}</p>}

          <h2>Tema</h2>
          <div class="st-themes" role="radiogroup" aria-label="Tema">
            {THEMES.map((t) => (
              <button key={t.key} role="radio" aria-checked={theme === t.key} class={theme === t.key ? 'on' : ''}
                disabled={busy} onClick={() => pickTheme(t.key)}>
                {t.label}
              </button>
            ))}
          </div>

          {person && (
            <>
              <h2>Giorni visibili a piano</h2>
              <div class="st-themes" role="radiogroup" aria-label="Giorni visibili a piano">
                {DAY_OPTIONS.map((n) => (
                  <button key={n} role="radio" aria-checked={days === n} class={days === n ? 'on' : ''}
                    disabled={busy} onClick={() => setDays(n)}>
                    {n}
                  </button>
                ))}
              </div>

              <h2>Cosa vuoi pianificare?</h2>
              <div class="st-checks">
                {MEALS.map((m) => (
                  <label key={m.key}>
                    <input type="checkbox" checked={meals.includes(m.key)} disabled={busy || (meals.length === 1 && meals.includes(m.key))}
                      onChange={() => toggleMeal(m.key)} />
                    {m.label}
                  </label>
                ))}
              </div>
            </>
          )}

          {people.length > 1 && (
            <>
              <h2>Utente</h2>
              <button class="st-switch" onClick={switchPerson}>Cambia utente</button>
            </>
          )}

          <h2>Account</h2>
          <button class="st-switch" onClick={logout}>Esci</button>
        </div>
        <Loader show={busy} />
      </section>
    </div>
  );
}
