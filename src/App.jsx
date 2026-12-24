import { useState, useEffect } from 'preact/hooks';
import { AppContext } from './context.jsx';
import { createSource } from './api/index.js';
import { login as apiLogin, register as apiRegister, refresh } from './api/auth.js';
import { SESSION_KEY } from './config.js';
import { Layout } from './components/Layout.jsx';
import { Login } from './screens/Login.jsx';
import { PersonPicker } from './screens/PersonPicker.jsx';
import { applyTheme } from './theme.js';

function Splash() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 5000); return () => clearTimeout(t); }, []);
  return (
    <div class="splash">
      <div style="text-align:center">
        Caricamento…
        {slow && <p>Il server si sta avviando, può servire fino a un minuto.</p>}
      </div>
    </div>
  );
}

export function App() {
  // session: null | { token, source, settings, people }
  const [session, setSession] = useState(null);
  const [personId, setPersonId] = useState(null); // chiesto a ogni apertura dell'app
  const [boot, setBoot] = useState(() => (localStorage.getItem(SESSION_KEY) ? 'loading' : 'done')); // loading | error | done
  const [bootError, setBootError] = useState('');

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    setPersonId(null);
    setSession(null);
    setBoot('done');
  }

  async function openSession(token) {
    const source = createSource(token, { onUnauthorized: logout });
    const settings = await source.loadSettings(); // lancia se token errato / server KO
    const people = await source.people().catch(() => []); // nessuna riga = nessuna scelta utente
    localStorage.setItem(SESSION_KEY, token);
    setSession({ token, source, settings, people });
  }

  async function login({ email, password, inviteCode, signup }) {
    const { token } = signup ? await apiRegister(email, password, inviteCode) : await apiLogin(email, password);
    await openSession(token);
  }

  // Ripristino sessione salvata: solo un 401 la invalida; con server spento/offline si può riprovare
  async function restore() {
    const saved = localStorage.getItem(SESSION_KEY);
    if (!saved) return setBoot('done');
    setBoot('loading');
    try {
      await openSession((await refresh(saved)).token);
      setBoot('done');
    } catch (e) {
      if (e.status === 401) return logout();
      setBootError(e.message || 'Errore');
      setBoot('error');
    }
  }
  useEffect(() => { restore(); }, []);

  const people = session?.people || [];
  const person = people.find((p) => String(p.id) === String(personId)) || null;

  // Il tema segue la persona scelta
  useEffect(() => { if (person) applyTheme(person.theme); }, [person?.id, person?.theme]);

  // Salva le preferenze della persona scelta (aggiornamento immediato in locale, annullato se il server rifiuta)
  async function savePrefs(patch) {
    if (!person) return;
    const merge = (p) => setSession((s) => ({ ...s, people: s.people.map((x) => (x.id === person.id ? { ...x, ...p } : x)) }));
    const before = { theme: person.theme, giorniVisibili: person.giorniVisibili, pastiPianificati: person.pastiPianificati };
    merge({ ...patch, ...(patch.pastiPianificati ? { pastiPianificati: patch.pastiPianificati.join(',') } : {}) });
    try {
      await session.source.savePerson(person.id, patch);
    } catch (e) {
      merge(before);
      throw e;
    }
  }
  async function saveTheme(theme) {
    const t = applyTheme(theme);
    await savePrefs({ theme: t });
  }

  if (boot === 'loading') return <Splash />;
  if (boot === 'error') {
    return (
      <div class="login">
        <div class="login-card">
          <div class="login-logo">🍽️</div>
          <p class="error" role="alert">{bootError}</p>
          <button type="button" onClick={restore}>Riprova</button>
          <button type="button" class="btn-link" onClick={logout}>Esci</button>
        </div>
      </div>
    );
  }
  if (!session) return <Login onLogin={login} />;
  if (people.length && !person) return <PersonPicker people={people} onPick={setPersonId} />;

  const ctx = {
    source: session.source,
    settings: session.settings,
    logout,
    person,
    people,
    switchPerson: () => setPersonId(null),
    saveTheme,
    savePrefs,
  };

  return (
    <AppContext.Provider value={ctx}>
      <Layout />
    </AppContext.Provider>
  );
}
