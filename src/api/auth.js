import { API_URL } from '../config.js';

/** Errore HTTP/di rete; `status` è 0 quando il server non è raggiungibile. */
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

/** Richiesta JSON al backend. Risposte di errore attese: { error: "messaggio" }. */
export async function request(method, path, { token, body } = {}) {
  if (API_URL.includes('INSERISCI_QUI')) throw new ApiError('API_URL non configurato in src/config.js', 0);
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Server non raggiungibile', 0);
  }
  if (res.status === 204) return null;
  let json = null;
  try { json = await res.json(); } catch { /* corpo non JSON */ }
  if (!res.ok) throw new ApiError(json?.error || `Errore server (HTTP ${res.status})`, res.status);
  return json;
}

/** -> { token, email } */
export const login = (email, password) => request('POST', '/api/auth/login', { body: { email, password } });
export const register = (email, password, inviteCode) =>
  request('POST', '/api/auth/register', { body: { email, password, inviteCode } });
/** Verifica il token salvato e ne ottiene uno rinnovato (sessione scorrevole). */
export const refresh = (token) => request('GET', '/api/auth/me', { token });
