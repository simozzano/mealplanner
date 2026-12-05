import { useState, useEffect } from 'preact/hooks';
import { AppContext } from './context.jsx';
import { createSource } from './api/index.js';
import { MOCK_TOKEN, SESSION_KEY } from './config.js';
import { resetMock } from './api/mockSource.js';
import { Layout } from './components/Layout.jsx';
import { Login } from './screens/Login.jsx';
import { PersonPicker } from './screens/PersonPicker.jsx';
import { applyTheme } from './theme.js';

export function App() {
  // session: null | { token, source, settings, people }
  const [session, setSession] = useState(null);
  const [personId, setPersonId] = useState(null); // chiesto a ogni apertura dell'app
  const [booting, setBooting] = useState(() => !!localStorage.getItem(SESSION_KEY));

  async function login(token) {
    const source = createSource(token);
    const settings = await source.loadSettings(); // lancia se token errato / server KO
    const people = await source.list('appSettings').catch(() => []); // foglio assente = nessuna scelta utente
    localStorage.setItem(SESSION_KEY, token);
    setSession({ token, source, settings, people });
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    setPersonId(null);
    setSession(null);
  }

  const people = session?.people || [];
  const person = people.find((p) => String(p.id) === String(personId)) || null;

  // Il tema segue la persona scelta
  useEffect(() => { if (person) applyTheme(person.theme); }, [person?.id, person?.theme]);

  async function saveTheme(theme) {
    const t = applyTheme(theme);
    if (!person) return;
    await session.source.update('appSettings', person.id, { theme: t });
    setSession((s) => ({ ...s, people: s.people.map((p) => (p.id === person.id ? { ...p, theme: t } : p)) }));
  }

  // Ripristino sessione salvata
  useEffect(() => {
    const saved = localStorage.getItem(SESSION_KEY);
    if (!saved) return;
    login(saved)
      .catch(() => localStorage.removeItem(SESSION_KEY))
      .finally(() => setBooting(false));
  }, []);

  if (booting) return <div class="splash">Caricamento…</div>;
  if (!session) return <Login onLogin={login} />;
  if (people.length && !person) return <PersonPicker people={people} onPick={setPersonId} />;

  const ctx = {
    source: session.source,
    settings: session.settings,
    isMock: session.token === MOCK_TOKEN,
    logout,
    person,
    people,
    switchPerson: () => setPersonId(null),
    saveTheme,
    resetMock: () => { resetMock(); window.location.reload(); },
  };

  return (
    <AppContext.Provider value={ctx}>
      <Layout />
    </AppContext.Provider>
  );
}
