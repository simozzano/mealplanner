import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

// Valore: { source (client del backend, vedi api/httpSource.js), settings, logout, person, people, switchPerson, saveTheme, savePrefs }
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
