import { MEALS, parseISO } from '../../lib/planner.js';
import { formatQty } from '../../lib/shopping.js';

const fmtDay = (iso) => parseISO(iso).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * Elenco dei pasti programmati che contribuiscono a una voce della spesa.
 * `detail` = risposta di GET /api/shopping/items/{id} (null mentre carica).
 */
export function ItemInfo({ item, detail, onClose }) {
  const meals = detail?.meals || [];
  const manuale = detail?.manuale;

  return (
    <div class="sp-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sp-dialog" role="dialog" aria-modal="true">
        <h2>{item.nome}</h2>
        <p class="muted sp-info-total">Totale: {formatQty(item.quantita, item.unita)}</p>
        {!detail && <p class="muted">Caricamento…</p>}
        {detail && (
          <ul class="sp-info-list">
            {meals.map((m) => (
              <li key={m.key}>
                {m.data ? (
                  <span class="sp-info-what">
                    <strong>{m.ricetta}</strong>
                    <small>{fmtDay(m.data)} · {MEALS.find((x) => x.key === m.pasto)?.label || m.pasto}</small>
                  </span>
                ) : <span class="sp-info-what muted">Pasto non più in planner</span>}
                <span class="sp-qty">{formatQty(m.quantita, item.unita)}</span>
              </li>
            ))}
            {manuale != null && (
              <li><span class="sp-info-what"><strong>Inserito a mano</strong></span><span class="sp-qty">{formatQty(manuale, item.unita)}</span></li>
            )}
            {!meals.length && manuale == null && <li class="muted">Nessuna informazione sui pasti per questa voce.</li>}
          </ul>
        )}
        <div class="sp-actions"><button onClick={onClose}>Chiudi</button></div>
      </div>
    </div>
  );
}
