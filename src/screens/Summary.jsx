import { useState, useEffect, useMemo } from 'preact/hooks';
import { useApp } from '../context.jsx';
import { FITNESS_URL } from '../config.js';
import { headerDate, todayAndTomorrow, kcalStatus } from '../lib/summary.js';
import { addDays, toISO } from '../lib/planner.js';
import { Settings } from './Settings.jsx';
import '../styles/summary.css';

const Chevron = () => <span class="sm-chev" aria-hidden="true">›</span>;
const MACROS = ['Carboidrati', 'Proteine', 'Grassi'];

// Dati nutrizionali dell'app Fitness: non ancora collegata, quindi non disponibili
const KCAL = { taken: null, target: null, macros: null, linked: false };

export function Summary() {
  const { source, person } = useApp();
  const [rows, setRows] = useState(null);
  const [recipeCount, setRecipeCount] = useState(null);
  const [baseCount, setBaseCount] = useState(null);
  const [cartCount, setCartCount] = useState(null);
  const [dayOpen, setDayOpen] = useState(null); // iso del giorno aperto nella modale
  const [error, setError] = useState('');
  const [kcalOpen, setKcalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const now = new Date();
    let stale = false;
    const ok = (fn) => (v) => { if (!stale) fn(v); };
    const fail = (e) => { if (!stale) setError(e.message); };
    source.planner(toISO(now), toISO(addDays(now, 1))).then(ok(setRows)).catch(fail);
    source.recipes({ limit: 1 }).then(ok((p) => setRecipeCount(p.total))).catch(fail);
    source.recipes({ kind: 'base', limit: 1 }).then(ok((p) => setBaseCount(p.total))).catch(fail);
    source.shopping().then(ok((s) => setCartCount(s.count - s.boughtCount))).catch(fail);
    return () => { stale = true; };
  }, [source]);

  const days = useMemo(() => (rows ? todayAndTomorrow(rows) : null), [rows]);
  const openDay = days?.find((d) => d.iso === dayOpen);
  const status = kcalStatus(KCAL.taken, KCAL.target);
  const go = (path) => { window.location.hash = path; };

  return (
    <section class="sm">
      <header class="sm-head">
        <div>
          <h1>Riepilogo</h1>
          <p class="sm-sub">{headerDate()}</p>
        </div>
        <button class="sm-user" aria-label={`Impostazioni${person ? ` (${person.persona})` : ''}`} onClick={() => setSettingsOpen(true)}>
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
          </svg>
        </button>
      </header>
      {error && <p class="error">{error}</p>}

      <div class="sm-card">
        <h2>Oggi e domani</h2>
        {!days && !error && <p class="muted">Caricamento…</p>}
        {days && days.map((d) => (
          <button class="sm-day" key={d.iso} onClick={() => setDayOpen(d.iso)} aria-label={`Dettaglio ${d.label}`}>
            <div class="sm-day-name"><strong>{d.label}</strong><small>{d.short}</small></div>
            <ul class="sm-meals">
              {d.meals.map((m) => (
                <li key={m.id}><span class="sm-pill">{m.pasto}</span><span class="sm-meal-title">{m.titolo}</span></li>
              ))}
              {!d.meals.length && <li class="muted">{d.skipped ? 'Giornata saltata' : 'Nessun pasto pianificato'}</li>}
            </ul>
          </button>
        ))}
      </div>
      <button class="sm-link" onClick={() => go('/piano')}>Vai al piano <Chevron /></button>

      <div class="sm-grid">
        <button class="sm-card sm-tile" onClick={() => setKcalOpen(true)}>
          <h2>kcal giornaliere <Chevron /></h2>
          {status ? (
            <p class={`sm-kcal ${status}`}>{Math.round(KCAL.taken)}<small> / {Math.round(KCAL.target)}</small></p>
          ) : (
            <p class="sm-na">non disponibile</p>
          )}
        </button>
        <button class="sm-card sm-tile" onClick={() => go('/spesa')}>
          <h2>Spesa <Chevron /></h2>
          <p class="sm-num">{cartCount ?? '–'}</p>
        </button>
      </div>

      <div class="sm-grid">
        <button class="sm-card sm-tile" onClick={() => go('/ricette')}>
          <h2>Ricette <Chevron /></h2>
          <p class="sm-num">{recipeCount ?? '–'}</p>
        </button>
        <button class="sm-card sm-tile" onClick={() => { sessionStorage.setItem('mp_recipes_kind', 'base'); go('/ricette'); }}>
          <h2>Preparazioni base <Chevron /></h2>
          <p class="sm-num">{baseCount ?? '–'}</p>
        </button>
      </div>

      {settingsOpen && <Settings onClose={() => setSettingsOpen(false)} />}

      {openDay && (
        <div class="sm-overlay" onClick={(e) => e.target === e.currentTarget && setDayOpen(null)}>
          <div class="sm-modal" role="dialog" aria-modal="true" aria-label={`Pasti: ${openDay.label}`}>
            <h2>{openDay.label} · {openDay.short}</h2>
            {!openDay.meals.length && <p class="muted">{openDay.skipped ? 'Giornata saltata' : 'Nessun pasto pianificato'}</p>}
            <ul class="sm-detail">
              {openDay.meals.map((m) => (
                <li key={m.id}>
                  {m.foto ? <img class="sm-thumb" src={m.foto} alt="" /> : <span class="sm-thumb sm-thumb-empty">🍽️</span>}
                  <div>
                    <span class="sm-pill">{m.pasto}</span>
                    <strong class="sm-detail-title">{m.titolo}</strong>
                    {m.persone ? <small class="muted">👥 {m.persone}</small> : null}
                  </div>
                </li>
              ))}
            </ul>
            <button class="sm-close" onClick={() => setDayOpen(null)}>Chiudi</button>
          </div>
        </div>
      )}

      {kcalOpen && (
        <div class="sm-overlay" onClick={(e) => e.target === e.currentTarget && setKcalOpen(false)}>
          <div class="sm-modal" role="dialog" aria-modal="true" aria-label="kcal giornaliere">
            <h2>kcal giornaliere</h2>
            <ul class="sm-macros">
              {MACROS.map((m) => (
                <li key={m}><span>{m}</span><span class="muted">{KCAL.macros?.[m] ?? 'non disponibile'}</span></li>
              ))}
            </ul>
            <a class={`sm-fitness${FITNESS_URL ? '' : ' off'}`} href={FITNESS_URL || undefined} target="_blank" rel="noopener"
              aria-disabled={!FITNESS_URL}>
              {KCAL.linked ? "Vai all'app Fitness" : "Apri l'app Fitness"}
            </a>
            <button class="sm-close" onClick={() => setKcalOpen(false)}>Chiudi</button>
          </div>
        </div>
      )}
    </section>
  );
}
