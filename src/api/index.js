import { createHttpSource } from './httpSource.js';

/** Client del backend per il token di accesso dato. */
export const createSource = (token, opts) => createHttpSource(token, opts);
