"""Test end-to-end delle API su un Postgres di prova.

ATTENZIONE: svuota tutte le tabelle del database indicato. Usa un database dedicato (es. un branch Neon),
mai quello di produzione:

    set TEST_DATABASE_URL=postgresql://...      (PowerShell: $env:TEST_DATABASE_URL="...")
    pip install httpx
    python -m unittest test_api -v

Senza TEST_DATABASE_URL i test vengono saltati.
"""
import os
import unittest

TEST_DB = os.environ.get('TEST_DATABASE_URL', '')
if TEST_DB:
    os.environ['DATABASE_URL'] = TEST_DB
    os.environ['JWT_SECRET'] = 'test-secret-' + 'x' * 32


@unittest.skipUnless(TEST_DB, 'TEST_DATABASE_URL non impostata')
class Api(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import psycopg
        from fastapi.testclient import TestClient

        import db_schema as sch
        import main

        with psycopg.connect(TEST_DB, autocommit=True, prepare_threshold=None) as conn:
            for stmt in sch.ddl():
                conn.execute(stmt)
            tables = [t for t, _ in sch.ENTITIES.values()] + ['users', 'photos']
            conn.execute('truncate ' + ', '.join(sch.q(t) for t in tables))
            conn.execute("insert into impostazioni_categorie (id, nome, emoji) values ('c1','Carne e pesce','x'),('c2','Dispensa','y')")
            conn.execute("insert into impostazioni_ingredienti (id, nome, categoria, emoji) values "
                         "('i1','Carne macinata','Carne e pesce','z'),('i2','Pappardelle','Dispensa','z')")
        cls.client = TestClient(main.app)
        cls.client.__enter__()
        r = cls.client.post('/api/auth/register', json={'email': 'T@Example.it', 'password': 'password123'})
        assert r.status_code == 200, r.text
        cls.h = {'Authorization': 'Bearer ' + r.json()['token']}

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def call(self, method, path, status=200, **kw):
        r = self.client.request(method, path, headers=self.h, **kw)
        self.assertEqual(r.status_code, status, r.text)
        return r.json() if r.content else None

    def items(self, view=None):
        view = view or self.call('GET', '/api/shopping')
        return {i['nome']: i for g in view['groups'] for i in g['items']}

    def test_flusso_completo(self):
        # auth
        self.assertEqual(self.client.get('/api/shopping').status_code, 401)
        self.assertEqual(self.client.post('/api/auth/login', json={'email': 't@example.it', 'password': 'no'}).status_code, 401)
        self.assertEqual(self.client.post('/api/auth/register', json={'email': 'b@x.it', 'password': 'password123'}).status_code, 403)
        self.assertIn('token', self.call('GET', '/api/auth/me'))

        # preparazione base + ricetta che la usa
        rag = self.call('POST', '/api/recipes', json={
            'titolo': 'Ragù', 'base': True, 'porzioni': 4, 'tipo': 'Primo',
            'steps': [{'testo': 'Cuoci a lungo'}],
            'ingredienti': [{'nome': 'Carne macinata', 'quantita': 400, 'unita': 'gr'}]})
        self.assertTrue(rag['base'])
        self.assertEqual(rag['tipo'], '')
        papp = self.call('POST', '/api/recipes', json={
            'titolo': 'Pappardelle al ragù', 'tipo': 'Primo', 'porzioni': 2,
            'ingredienti': [{'nome': 'Pappardelle', 'quantita': 200, 'unita': 'gr'},
                            {'nome': 'x', 'quantita': 1.5, 'preparazioneId': rag['id']}]})
        self.assertEqual(papp['ingredienti'][1]['nome'], 'Ragù')
        self.assertEqual([r['recipe']['id'] for r in self.call('GET', '/api/recipes')['items']], [papp['id']])
        self.assertEqual([r['recipe']['id'] for r in self.call('GET', '/api/recipes?kind=base')['items']], [rag['id']])
        found = self.call('GET', '/api/recipes?ingredienti=carne')
        self.assertEqual([r['recipe']['id'] for r in found['items']], [papp['id']])
        self.assertEqual(found['total'], 1)
        self.assertEqual(self.call('GET', '/api/recipes?ingredienti=carne,zzz')['items'], [])
        self.assertEqual(self.call('GET', '/api/recipes?limit=1&offset=1')['items'], [])
        flat = self.call('GET', f"/api/recipes/{papp['id']}?persone=4&flatten=true")
        self.assertEqual([(i['nome'], i['quantita']) for i in flat['ingredienti']],
                         [('Pappardelle', 400), ('Carne macinata', 1200)])
        self.assertEqual(self.call('GET', f"/api/recipes/{rag['id']}")['usedIn'][0]['id'], papp['id'])
        self.call('POST', '/api/recipes', status=400, json={
            'titolo': 'Ciclo', 'ingredienti': [{'nome': 'x', 'preparazioneId': papp['id']}]})  # non è una base

        # pasto -> spesa
        meal = self.call('POST', '/api/planner/meals',
                         json={'data': '2026-12-25', 'pasto': 'cena', 'ricettaId': papp['id'], 'persone': 2})
        it = self.items()
        self.assertEqual((it['Carne macinata']['quantita'], it['Carne macinata']['categoria']), (600, 'Carne e pesce'))
        self.assertEqual(it['Pappardelle']['quantita'], 200)
        self.assertEqual(it['Carne macinata']['contributi'], {f"planner:{meal['id']}": 600})
        self.call('POST', '/api/planner/meals', status=400,
                  json={'data': '2026-12-25', 'pasto': 'cena', 'ricettaId': rag['id'], 'persone': 2})

        self.call('PUT', f"/api/planner/meals/{meal['id']}", json={'ricettaId': papp['id'], 'persone': 4})
        self.assertEqual(self.items()['Carne macinata']['quantita'], 1200)

        # inserimento manuale: si unisce, e finisce nello storico
        view = self.call('POST', '/api/shopping/items', json={'nome': 'carne macinata', 'quantita': 100, 'unita': 'gr'})
        self.assertEqual(self.items(view)['Carne macinata']['quantita'], 1300)
        self.assertEqual(view['count'], 2)
        view = self.call('POST', '/api/shopping/items', json={'nome': 'Funghi cardoncelli', 'quantita': 2})
        self.assertEqual(self.call('GET', '/api/shopping/suggest?q=cardon')['matches'][0]['nome'], 'Funghi cardoncelli')
        fid = self.items(view)['Funghi cardoncelli']['id']
        view = self.call('DELETE', f'/api/shopping/items/{fid}')
        self.assertEqual(view['count'], 2)
        self.assertEqual(self.call('GET', '/api/shopping/suggest?q=cardon')['past'][0]['nome'], 'Funghi cardoncelli')

        detail = self.call('GET', f"/api/shopping/items/{self.items()['Carne macinata']['id']}")
        self.assertEqual((detail['manuale'], len(detail['meals']), detail['meals'][0]['ricetta']),
                         (100, 1, 'Pappardelle al ragù'))

        # spunta, modifica, svuota acquistati
        pid = self.items()['Pappardelle']['id']
        view = self.call('PATCH', f'/api/shopping/items/{pid}', json={'acquistato': True})
        self.assertEqual(view['boughtCount'], 1)
        edited = self.call('PATCH', f"/api/shopping/items/{self.items()['Carne macinata']['id']}",
                           json={'quantita': 1500})
        self.assertEqual(self.items(edited)['Carne macinata']['contributi']['manuale'], 300)
        view = self.call('POST', '/api/shopping/clear-bought')
        self.assertEqual((view['count'], view['boughtCount']), (1, 0))
        self.assertEqual(self.call('GET', '/api/shopping?groupBy=supermercato')['groups'][0]['key'], 'Senza supermercato')

        # eliminando il pasto resta solo la parte manuale
        self.call('DELETE', f"/api/planner/meals/{meal['id']}", status=204)
        self.assertEqual(self.items()['Carne macinata']['quantita'], 300)

        # giorni saltati
        self.call('PUT', '/api/planner/days/2026-12-26/skipped', status=204, json={'skipped': True})
        rows = self.call('GET', '/api/planner?from=2026-12-26&to=2026-12-26')
        self.assertEqual([r['pasto'] for r in rows], ['saltato'])
        self.call('PUT', '/api/planner/days/2026-12-26/skipped', status=204, json={'skipped': False})
        self.assertEqual(self.call('GET', '/api/planner?from=2026-12-26&to=2026-12-26'), [])

        # eliminazione ricette
        self.call('DELETE', f"/api/recipes/{rag['id']}", status=409)
        self.call('DELETE', f"/api/recipes/{papp['id']}", status=204)
        self.call('DELETE', f"/api/recipes/{rag['id']}", status=204)
        self.call('GET', f"/api/recipes/{rag['id']}", status=404)

        # utenti app e impostazioni
        self.assertIn('categorie', self.call('GET', '/api/settings'))
        self.call('PATCH', '/api/people/nope', status=404, json={'theme': 'dark'})
        self.call('PATCH', '/api/people/p1', status=400, json={'theme': 'rosa'})

    def test_foto_in_ricetta(self):
        png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
        rec = self.call('POST', '/api/recipes', json={'titolo': 'Con foto', 'foto': png})
        self.assertRegex(rec['foto'], r'/api/photos/[0-9a-f-]{36}$')
        img = self.client.get(rec['foto'].replace('http://testserver', ''))  # pubblica, senza token
        self.assertEqual((img.status_code, img.headers['content-type']), (200, 'image/png'))
        self.call('DELETE', f"/api/recipes/{rec['id']}", status=204)


if __name__ == '__main__':
    unittest.main()
