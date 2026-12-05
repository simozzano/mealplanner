import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

// Valore: { source, settings, isMock, logout, resetMock, person, people, switchPerson, saveTheme }
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
