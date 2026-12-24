// URL base del backend (Render). In sviluppo locale vale http://localhost:8000 (vedi .env.development).
// Aperta da localhost (qualunque porta, anche una build di produzione) punta al backend locale; altrimenti a Render.
const LOCAL = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const DEFAULT_URL = LOCAL ? 'http://localhost:8000' : 'https://mealplanner-api-rpfx.onrender.com';
export const API_URL = (import.meta.env.VITE_API_URL || DEFAULT_URL).replace(/\/+$/, '');

// Link all'app Fitness (kcal e macronutrienti); vuoto = non configurato (VITE_FITNESS_URL)
export const FITNESS_URL = import.meta.env.VITE_FITNESS_URL || '';

// Chiave localStorage della sessione (token di accesso, resta salvato sul dispositivo)
export const SESSION_KEY = 'mp_session';
