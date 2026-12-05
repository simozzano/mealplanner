import { MEALS, parseISO, rowDate } from '../../lib/planner.js';
import { MANUALE, formatQty, parseContributi } from '../../lib/shopping.js';

const fmtDay = (iso) => parseISO(iso).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * Elenco dei pasti programmati che contribuiscono a una voce della spesa.
 * `planner` = righe Planner (null mentre carica), `recipes` = elenco ricette.
 */
export function ItemInfo({ item, planner, recipes, onClose }) {
  const contributi = parseContributi(item);
  const byId = planner && new Map(planner.map((p) => [`planner:${p.id}`, p]));
  const title = (id) => recipes?.find((r) => String(r.id) === String(id))?.titolo || 'Ricetta eliminata';

  const meals = Object.keys(contributi).filter((k) => k !== MANUALE).map((k) => {
    const p = byId?.get(k);
    return { key: k, qty: contributi[k], p };
  }).sort((a, b) => String(a.p ? rowDate(a.p) : '9').localeCompare(String(b.p ? rowDate(b.p) : '9')));

  return (
    <div class="sp-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sp-dialog" role="dialog" aria-modal="true">
        <h2>{item.nome}</h2>
        <p class="muted sp-info-total">Totale: {formatQty(item.quantita, item.unita)}</p>
        {!planner && <p class="muted">Caricamento…</p>}
        {planner && (
          <ul class="sp-info-list">
            {meals.map(({ key, qty, p }) => (
              <li key={key}>
                {p ? (
                  <span class="sp-info-what">
                    <strong>{title(p.ricettaId)}</strong>
                    <small>{fmtDay(rowDate(p))} · {MEALS.find((m) => m.key === p.pasto)?.label || p.pasto}</small>
                  </span>
                ) : <span class="sp-info-what muted">Pasto non più in planner</span>}
                <span class="sp-qty">{formatQty(qty, item.unita)}</span>
              </li>
            ))}
            {MANUALE in contributi && (
              <li><span class="sp-info-what"><strong>Inserito a mano</strong></span><span class="sp-qty">{formatQty(contributi[MANUALE], item.unita)}</span></li>
            )}
            {!meals.length && !(MANUALE in contributi) && <li class="muted">Nessuna informazione sui pasti per questa voce.</li>}
          </ul>
        )}
        <div class="sp-actions"><button onClick={onClose}>Chiudi</button></div>
      </div>
    </div>
  );
}
