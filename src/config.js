// URL base del backend (Render). In sviluppo locale vale http://localhost:8000 (vedi .env.development).
export const API_URL = (import.meta.env.VITE_API_URL || 'https://mealplanner-api-rpfx.onrender.com').replace(/\/+$/, '');

// Chiave localStorage della sessione (token di accesso, resta salvato sul dispositivo)
export const SESSION_KEY = 'mp_session';
