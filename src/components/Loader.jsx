/** Overlay a schermo intero con spinner: blocca i click mentre un'azione è in corso. */
export function Loader({ show, label = 'Salvataggio…' }) {
  if (!show) return null;
  return (
    <div class="loader" role="status" aria-live="polite">
      <div class="loader-box">
        <span class="loader-spin" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  );
}
