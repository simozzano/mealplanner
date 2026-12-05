export function PersonPicker({ people, onPick }) {
  return (
    <div class="login">
      <div class="login-card">
        <div class="login-logo">🍽️</div>
        <h1>Chi sei?</h1>
        <div class="person-list">
          {people.map((p) => (
            <button key={p.id} type="button" onClick={() => onPick(p.id)}>{p.persona}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
