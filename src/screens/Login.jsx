import { useState } from 'preact/hooks';

export function Login({ onLogin }) {
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function toggle() {
    setSignup(!signup);
    setError('');
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (signup) {
      if (password.length < 8) return setError('La password deve avere almeno 8 caratteri');
      if (password !== confirm) return setError('Le password non coincidono');
    }
    setBusy(true);
    setError('');
    try {
      await onLogin({ email: email.trim(), password, inviteCode: inviteCode.trim(), signup });
    } catch (err) {
      setError(err.message || 'Accesso non riuscito');
      setBusy(false);
    }
  }

  return (
    <div class="login">
      <form class="login-card" onSubmit={submit}>
        <div class="login-logo">🍽️</div>
        <h1>Meal Planner</h1>
        <input
          type="email"
          placeholder="Email"
          autocomplete="username"
          value={email}
          onInput={(e) => setEmail(e.currentTarget.value)}
          required
          autofocus
        />
        <input
          type="password"
          placeholder="Password"
          autocomplete={signup ? 'new-password' : 'current-password'}
          value={password}
          onInput={(e) => setPassword(e.currentTarget.value)}
          required
        />
        {signup && (
          <>
            <input
              type="password"
              placeholder="Ripeti la password"
              autocomplete="new-password"
              value={confirm}
              onInput={(e) => setConfirm(e.currentTarget.value)}
              required
            />
            <input
              type="text"
              placeholder="Codice di invito (non serve per il primo utente)"
              autocomplete="off"
              value={inviteCode}
              onInput={(e) => setInviteCode(e.currentTarget.value)}
            />
          </>
        )}
        {error && <p class="error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>
          {busy ? 'Attendi…' : signup ? 'Crea account' : 'Entra'}
        </button>
        <button type="button" class="btn-link" onClick={toggle}>
          {signup ? 'Ho già un account' : 'Crea un account'}
        </button>
      </form>
    </div>
  );
}
