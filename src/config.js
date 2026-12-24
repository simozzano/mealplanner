// URL base del backend (Render). In sviluppo locale vale http://localhost:8000 (vedi .env.development).
export const API_URL = (import.meta.env.VITE_API_URL || 'https://mealplanner-api-rpfx.onrender.com').replace(/\/+$/, '');

// Link all'app Fitness (kcal e macronutrienti); vuoto = non configurato (VITE_FITNESS_URL)
export const FITNESS_URL = import.meta.env.VITE_FITNESS_URL || '';

// Chiave localStorage della sessione (token di accesso, resta salvato sul dispositivo)
export const SESSION_KEY = 'mp_session';
