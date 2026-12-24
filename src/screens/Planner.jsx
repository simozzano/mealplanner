import { useState, useEffect, useMemo, useCallback, useRef } from 'preact/hooks';
import { useApp } from '../context.jsx';
import {
  MEALS, planPrefs, periodFor, shiftPeriod, dayStatus, parseISO, toISO, groupBySlot, datesSkipped,
} from '../lib/planner.js';
import { Loader } from '../components/Loader.jsx';
import { MealDialog } from './planner/MealDialog.jsx';
import { MealWizard } from './planner/MealWizard.jsx';
import { dayMeals } from '../lib/summary.js';
import '../styles/summary.css';
import '../styles/planner.css';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtDay = (iso) => parseISO(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
const fmtLong = (iso) => parseISO(iso).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });

const STATUS_LABEL = {
  ok: 'tutti i pasti pianificati', partial: 'alcuni pasti pianificati', empty: 'nessun pasto pianificato', skip: 'giornata saltata',
};

export function Planner() {
  const { source, settings, person } = useApp();
  const prefs = planPrefs(person);
  const [anchor, setAnchor] = useState(() => new Date());
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // null | {type:'day', iso} | {type:'wizard', preset} | {type:'edit', entry, iso}
  const [ui, setUi] = useState(null);

  const { days, first, last } = useMemo(() => periodFor(anchor, prefs.days), [anchor, prefs.days]);
  const today = toISO(new Date());
  const skipped = useMemo(() => datesSkipped(rows), [rows]);
  const slots = useMemo(() => groupBySlot(rows), [rows]);

  // Si caricano solo i pasti del periodo visualizzato
  const reloadRows = useCallback(async () => {
    try {
      setRows(await source.planner(first, last));
    } catch (e) {
      setError(e.message);
    }
  }, [source, first, last]);
  useEffect(() => { reloadRows(); }, [reloadRows]);

  // Il giorno corrente deve essere visibile all'apertura (e quando si torna al periodo corrente)
  const todayRef = useRef(null);
  const [goToday, setGoToday] = useState(0); // cambia a ogni pressione di "Oggi", anche se il periodo è già quello corrente
  useEffect(() => {
    todayRef.current?.scrollIntoView({ block: 'center', inline: 'center' });
  }, [first, last, goToday]);

  async function run(fn, next = null) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      await fn();
      setUi(next);
      await reloadRows();
      return true;
    } catch (e) {
      setError(e.message || 'Errore');
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const onWizardConfirm = ({ iso, pasto, ricettaId, persone, ingredienti }) =>
    run(() => source.addMeal({ data: iso, pasto, ricettaId, persone, ingredienti }));
  const onEditSave = ({ ricettaId, persone }) =>
    run(() => source.updateMeal(ui.entry.id, { ricettaId, persone }), { type: 'day', iso: ui.iso });
  // "Salta la giornata" è una bozza locale finché non si preme Salva
  const [skipDraft, setSkipDraft] = useState(null); // { iso, value } | null
  const closeDay = () => { setSkipDraft(null); setUi(null); };
  const onSkipSave = () => run(
    () => source.setSkipped(skipDraft.iso, skipDraft.value),
    { type: 'day', iso: skipDraft.iso },
  ).then((ok) => ok && setSkipDraft(null));
  const draftOn = (iso) => (skipDraft?.iso === iso ? skipDraft.value : skipped.has(iso));
  const skipDirty = (iso) => skipDraft?.iso === iso && skipDraft.value !== skipped.has(iso);
  const onEditDelete = () => run(() => source.removeMeal(ui.entry.id), { type: 'day', iso: ui.iso });

  const label = `${fmtDay(first)} – ${fmtDay(last)}`;
  const statusCtx = { skipped, slots };

  const dayEntries = (iso) => MEALS.flatMap((m) => (slots[`${iso}|${m.key}`] || []).map((e) => ({ e, m })));

  return (
    <section class="planner">
      <div class="pl-head">
        <div>
          <h1>Piano</h1>
          <div class="pl-nav">
            <button onClick={() => setAnchor(shiftPeriod(anchor, prefs.days, -1))} aria-label="Periodo precedente">‹</button>
            <span class="pl-range">{label}</span>
            <button onClick={() => setAnchor(shiftPeriod(anchor, prefs.days, 1))} aria-label="Periodo successivo">›</button>
          </div>
        </div>
        <button class="pl-today" onClick={() => { setAnchor(new Date()); setGoToday((n) => n + 1); }}>Oggi</button>
      </div>
      {error && <p class="error">{error}</p>}

      <ul class="pl-days">
        {days.map((iso) => {
          const status = dayStatus(iso, statusCtx, prefs.meals);
          const d = parseISO(iso);
          const meals = dayMeals(rows, iso);
          return (
            <li key={iso}>
              <button
                ref={iso === today ? todayRef : null}
                class={`pl-day${iso === today ? ' is-today' : ''}`}
                onClick={() => setUi({ type: 'day', iso })}
                aria-label={`${fmtLong(iso)}: ${STATUS_LABEL[status]}`}
              >
                <span class="pl-day-head">
                  <span class={`pl-dot ${status}`}>{d.getDate()}</span>
                  <span class="pl-day-text">
                    <strong>{cap(d.toLocaleDateString('it-IT', { weekday: 'long' }))}</strong>
                    <small>{cap(d.toLocaleDateString('it-IT', { month: 'long' }))}</small>
                  </span>
                </span>
                <span class="pl-day-meals">
                  {meals.map((m) => (
                    <span class="pl-meal" key={m.id}><span class="sm-pill">{m.pasto}</span><span class="sm-meal-title">{m.titolo}</span></span>
                  ))}
                  {!meals.length && <span class="muted">{status === 'skip' ? 'Giornata saltata' : 'Nessun pasto pianificato'}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {ui?.type === 'day' && (
        <div class="pl-overlay" onClick={(e) => e.target === e.currentTarget && closeDay()}>
          <div class="pl-dialog" role="dialog" aria-modal="true">
            <h2>{fmtLong(ui.iso)}</h2>
            <label class="pl-skip">
              <input type="checkbox" checked={draftOn(ui.iso)} disabled={busy}
                onChange={(e) => setSkipDraft({ iso: ui.iso, value: e.currentTarget.checked })} />
              Salta la giornata
            </label>
            {dayEntries(ui.iso).length === 0 && <p class="muted">Nessun pasto pianificato.</p>}
            <ul class="pl-recipes">
              {dayEntries(ui.iso).map(({ e, m }) => {
                const rec = e.ricetta;
                return (
                  <li key={e.id}>
                    <button class="pl-recipe" onClick={() => setUi({ type: 'edit', entry: e, iso: ui.iso })}>
                      {rec?.foto ? <img class="pl-thumb" src={rec.foto} alt="" /> : <span class="pl-thumb pl-thumb-empty">🍽️</span>}
                      <span class="pl-entry-text">
                        <span class="pl-entry-title">{rec ? rec.titolo : 'Ricetta eliminata'}</span>
                        <span class="pl-entry-sub">{m.label} · 👥 {e.persone}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div class="pl-sub">Aggiungi pasto</div>
            <div class="pl-chips">
              {MEALS.map((m) => (
                <button key={m.key} onClick={() => setUi({ type: 'wizard', preset: { iso: ui.iso, pasto: m.key } })}>
                  {m.label}
                </button>
              ))}
            </div>
            <div class="pl-actions">
              <button onClick={closeDay} disabled={busy}>{skipDirty(ui.iso) ? 'Annulla' : 'Chiudi'}</button>
              {skipDirty(ui.iso) && <button class="primary" disabled={busy} onClick={onSkipSave}>Salva</button>}
            </div>
          </div>
        </div>
      )}

      {ui?.type === 'wizard' && (
        <MealWizard
          source={source}
          settings={settings}
          preset={ui.preset}
          busy={busy}
          onConfirm={onWizardConfirm}
          onClose={() => setUi(ui.preset.iso ? { type: 'day', iso: ui.preset.iso } : null)}
        />
      )}

      {ui?.type === 'edit' && (
        <MealDialog
          title={`${MEALS.find((m) => m.key === ui.entry.pasto)?.label} · ${fmtDay(ui.iso)}`}
          source={source}
          entry={ui.entry}
          busy={busy}
          onSave={onEditSave}
          onDelete={onEditDelete}
          onClose={() => setUi({ type: 'day', iso: ui.iso })}
        />
      )}
      <Loader show={busy} />
    </section>
  );
}
