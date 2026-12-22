import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../config.js', () => ({ API_URL: 'http://api.test', MOCK_TOKEN: 'mock', SESSION_KEY: 'mp_session' }));

import { createHttpSource } from './httpSource.js';
import { login, refresh } from './auth.js';

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => { if (body === undefined) throw new Error('no body'); return body; },
});

describe('httpSource', () => {
  let fetchMock;
  beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); });
  afterEach(() => vi.unstubAllGlobals());

  it('invia il token Bearer e il body JSON', async () => {
    fetchMock.mockResolvedValue(reply(200, { id: 'x' }));
    const src = createHttpSource('tok');
    await src.addMeal({ data: '2026-12-25', pasto: 'cena', ricettaId: 'r', persone: 2 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://api.test/api/planner/meals');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toMatchObject({ pasto: 'cena', persone: 2 });
  });

  it('costruisce le query ignorando i valori vuoti', async () => {
    fetchMock.mockResolvedValue(reply(200, []));
    const src = createHttpSource('t');
    await src.recipes({ kind: 'base', q: '', terms: ['carne', 'riso'] });
    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/api/recipes?kind=base&ingredienti=carne%2Criso&limit=20&offset=0');
    await src.recipe('a/b', { persone: 4, flatten: true });
    expect(fetchMock.mock.calls[1][0]).toBe('http://api.test/api/recipes/a%2Fb?persone=4&flatten=true');
    await src.planner('2026-12-01', '2026-12-14');
    expect(fetchMock.mock.calls[2][0]).toBe('http://api.test/api/planner?from=2026-12-01&to=2026-12-14');
  });

  it('spesa: metodi e parametri di vista', async () => {
    fetchMock.mockResolvedValue(reply(200, {}));
    const src = createHttpSource('t');
    const v = { groupBy: 'supermercato', supermercato: 'Coop' };
    await src.editItem('i1', { acquistato: true }, v);
    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/api/shopping/items/i1?groupBy=supermercato&supermercato=Coop');
    expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');
    await src.clearBought(v);
    expect(fetchMock.mock.calls[1][1].method).toBe('POST');
  });

  it('saveRecipe: POST se nuova, PUT se esistente; delete accetta 204', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, {})).mockResolvedValueOnce(reply(200, {})).mockResolvedValueOnce(reply(204));
    const src = createHttpSource('t');
    await src.saveRecipe(null, { titolo: 'A' });
    await src.saveRecipe('r1', { titolo: 'A' });
    expect(fetchMock.mock.calls.map((c) => c[1].method)).toEqual(['POST', 'PUT']);
    await expect(src.deleteRecipe('r1')).resolves.toBeUndefined();
  });

  it("uploadPhoto restituisce l'url", async () => {
    fetchMock.mockResolvedValue(reply(200, { url: 'https://api/x' }));
    await expect(createHttpSource('t').uploadPhoto('data:image/jpeg;base64,AA==')).resolves.toBe('https://api/x');
  });

  it('401 chiama onUnauthorized e lancia con status', async () => {
    fetchMock.mockResolvedValue(reply(401, { error: 'Sessione scaduta' }));
    const onUnauthorized = vi.fn();
    await expect(createHttpSource('t', { onUnauthorized }).recipes()).rejects.toMatchObject({
      message: 'Sessione scaduta', status: 401,
    });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('errore di rete: status 0, nessun logout', async () => {
    fetchMock.mockRejectedValue(new TypeError('fail'));
    const onUnauthorized = vi.fn();
    await expect(createHttpSource('t', { onUnauthorized }).recipes()).rejects.toMatchObject({ status: 0 });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe('auth', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it('login manda email e password', async () => {
    fetch.mockResolvedValue(reply(200, { token: 'T' }));
    await expect(login('a@b.it', 'password1')).resolves.toEqual({ token: 'T' });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ email: 'a@b.it', password: 'password1' });
  });

  it('refresh con server in errore 500 non è un 401', async () => {
    fetch.mockResolvedValue(reply(500, undefined));
    await expect(refresh('t')).rejects.toMatchObject({ status: 500 });
  });
});
