import json
import unittest

from domain import recipes as rc
from domain import shopping as sp
from domain.units import convert, format_qty, js_round

SETTINGS = {
    'categorie': [{'nome': 'Dispensa', 'emoji': 'x'}, {'nome': 'Bevande', 'emoji': 'y'}],
    'ingredienti': [{'nome': 'Farina', 'categoria': 'Dispensa', 'emoji': 'z'}],
    'supermercati': [],
}


class Store:
    """Applica i piani come farebbe il database (id progressivi)."""

    def __init__(self):
        self.rows = []
        self.n = 0

    def add(self, ingredienti, origine=''):
        creates, updates = sp.plan_add(self.rows, SETTINGS, ingredienti, origine)
        for u in updates:
            self._row(u['id']).update(u['data'])
        for c in creates:
            self.n += 1
            self.rows.append({**{k: v for k, v in c.items() if k != 'tempId'}, 'id': f'n{self.n}'})

    def remove(self, origine):
        updates, deletes = sp.plan_remove(self.rows, origine)
        for u in updates:
            self._row(u['id']).update(u['data'])
        self.rows = [r for r in self.rows if r['id'] not in deletes]
        return deletes

    def replace(self, origine, ingredienti, restrict=False):
        if restrict:
            present = {sp.name_key(r['nome']) for r in self.rows if origine in json.loads(r['contributi'] or '{}')}
            ingredienti = [i for i in ingredienti if sp.name_key(i['nome']) in present]
        self.remove(origine)
        self.add(ingredienti, origine)

    def _row(self, rid):
        return next(r for r in self.rows if r['id'] == rid)


class Units(unittest.TestCase):
    def test_conversioni(self):
        self.assertEqual(convert(500, 'gr', 'kg'), 0.5)
        self.assertEqual(convert(2, 'kg', 'gr'), 2000)
        self.assertEqual(convert(250, 'ml', 'lt'), 0.25)
        self.assertIsNone(convert(1, 'gr', 'ml'))
        self.assertIsNone(convert(1, 'num.', 'gr'))

    def test_format_qty(self):
        self.assertEqual(format_qty(1500, 'gr'), '1,5 kg')
        self.assertEqual(format_qty(3, 'num.'), '3')

    def test_round_come_javascript(self):
        self.assertEqual(js_round(0.5), 1)
        self.assertEqual(js_round(2.5), 3)  # round() di Python darebbe 2
        self.assertEqual(js_round(-0.5), 0)


class Merge(unittest.TestCase):
    def test_unisce_nome_case_insensitive_con_conversione(self):
        s = Store()
        s.add([{'nome': 'Farina', 'quantita': 500, 'unita': 'gr'}], 'planner:1')
        s.add([{'nome': 'farina', 'quantita': 1, 'unita': 'kg'}], 'planner:2')
        self.assertEqual(len(s.rows), 1)
        r = s.rows[0]
        self.assertEqual((r['quantita'], r['unita'], r['categoria']), (1500, 'gr', 'Dispensa'))
        self.assertEqual(json.loads(r['contributi']), {'planner:1': 500, 'planner:2': 1000})

    def test_unita_incompatibili_restano_distinte(self):
        creates, _ = sp.plan_add([], SETTINGS, [
            {'nome': 'Latte', 'quantita': 1, 'unita': 'lt'},
            {'nome': 'Latte', 'quantita': 2, 'unita': 'num.'},
            {'nome': 'Latte', 'quantita': 500, 'unita': 'ml'},
        ], 'x')
        self.assertEqual(len(creates), 2)

    def test_non_unisce_a_voci_acquistate(self):
        rows = [{'id': 'a', 'nome': 'Sale', 'quantita': 1, 'unita': 'kg', 'acquistato': True}]
        creates, updates = sp.plan_add(rows, SETTINGS, [{'nome': 'Sale', 'quantita': 1, 'unita': 'kg'}], 'x')
        self.assertEqual((len(creates), len(updates)), (1, 0))

    def test_merge_nello_stesso_batch(self):
        creates, _ = sp.plan_add([], SETTINGS, [
            {'nome': 'Uova', 'quantita': 2, 'unita': 'num.'}, {'nome': 'uova', 'quantita': 3, 'unita': 'num.'}], 'x')
        self.assertEqual((len(creates), creates[0]['quantita']), (1, 5))

    def test_riga_storica_senza_contributi_diventa_manuale(self):
        rows = [{'id': 'a', 'nome': 'Sale', 'quantita': 2, 'unita': 'num.', 'acquistato': False, 'contributi': ''}]
        _, updates = sp.plan_add(rows, SETTINGS, [{'nome': 'Sale', 'quantita': 1, 'unita': 'num.'}], 'p')
        self.assertEqual(json.loads(updates[0]['data']['contributi']), {'manuale': 2, 'p': 1})

    def test_nota_aggiunta_una_sola_volta(self):
        s = Store()
        s.add([{'nome': 'Uova', 'quantita': 1, 'unita': 'num.', 'nota': 'bio'}], 'a')
        s.add([{'nome': 'Uova', 'quantita': 1, 'unita': 'num.', 'nota': 'bio'}], 'b')
        s.add([{'nome': 'Uova', 'quantita': 1, 'unita': 'num.', 'nota': 'grandi'}], 'c')
        self.assertEqual(s.rows[0]['nota'], 'bio; grandi')


class RemoveByOrigin(unittest.TestCase):
    def test_sottrae_il_contributo_e_mantiene_gli_altri(self):
        s = Store()
        s.add([{'nome': 'Farina', 'quantita': 500, 'unita': 'gr'}], 'planner:1')
        s.add([{'nome': 'Farina', 'quantita': 1, 'unita': 'kg'}], 'planner:2')
        self.assertEqual(s.remove('planner:1'), [])
        self.assertEqual((s.rows[0]['quantita'], s.rows[0]['origine']), (1000, 'planner:2'))

    def test_elimina_la_voce_se_non_resta_nulla(self):
        s = Store()
        s.add([{'nome': 'Uova', 'quantita': 2, 'unita': 'num.'}], 'planner:1')
        s.remove('planner:1')
        self.assertEqual(s.rows, [])

    def test_mantiene_la_parte_manuale(self):
        s = Store()
        s.add([{'nome': 'Uova', 'quantita': 6, 'unita': 'num.'}], '')
        s.add([{'nome': 'Uova', 'quantita': 2, 'unita': 'num.'}], 'planner:1')
        s.remove('planner:1')
        self.assertEqual(s.rows[0]['quantita'], 6)

    def test_ignora_voci_acquistate(self):
        rows = [{'id': 'a', 'nome': 'Sale', 'quantita': 1, 'unita': 'kg', 'acquistato': 'TRUE', 'contributi': '{"p":1}'}]
        self.assertEqual(sp.plan_remove(rows, 'p'), ([], []))


class Replace(unittest.TestCase):
    def test_sostituisce_il_contributo_mantenendo_gli_altri(self):
        s = Store()
        s.add([{'nome': 'Farina', 'quantita': 500, 'unita': 'gr'}], 'planner:1')
        s.add([{'nome': 'Farina', 'quantita': 1, 'unita': 'kg'}], 'planner:2')
        s.replace('planner:1', [{'nome': 'Farina', 'quantita': 200, 'unita': 'gr'},
                                {'nome': 'Uova', 'quantita': 2, 'unita': 'num.'}])
        farina = next(r for r in s.rows if r['nome'] == 'Farina')
        self.assertEqual(farina['quantita'], 1200)
        self.assertEqual(json.loads(farina['contributi']), {'planner:2': 1000, 'planner:1': 200})
        self.assertEqual(len(s.rows), 2)

    def test_elimina_le_voci_rimaste_senza_contributi(self):
        s = Store()
        s.add([{'nome': 'Uova', 'quantita': 2, 'unita': 'num.'}], 'planner:1')
        s.replace('planner:1', [{'nome': 'Sale', 'quantita': 1, 'unita': 'num.'}])
        self.assertEqual([r['nome'] for r in s.rows], ['Sale'])

    def test_restrict_to_existing(self):
        s = Store()
        s.add([{'nome': 'Farina', 'quantita': 500, 'unita': 'gr'}], 'planner:1')
        s.replace('planner:1', [{'nome': 'Farina', 'quantita': 800, 'unita': 'gr'},
                                {'nome': 'Uova', 'quantita': 2, 'unita': 'num.'}], restrict=True)
        self.assertEqual([(r['nome'], r['quantita']) for r in s.rows], [('Farina', 800)])


class EditGroupSearch(unittest.TestCase):
    def test_quantita_modificata_diventa_parte_manuale(self):
        row = {'nome': 'Farina', 'quantita': 500, 'unita': 'gr', 'contributi': '{"p":500}'}
        e = sp.plan_edit(row, {'quantita': 800})
        self.assertEqual(json.loads(e['contributi']), {'p': 500, 'manuale': 300})

    def test_cambio_unita_riscala_i_contributi(self):
        row = {'nome': 'Farina', 'quantita': 1000, 'unita': 'gr', 'contributi': '{"p":1000}'}
        e = sp.plan_edit(row, {'unita': 'kg', 'quantita': 1})
        self.assertEqual(json.loads(e['contributi']), {'p': 1})

    def test_quantita_sotto_i_contributi_riscala_proporzionalmente(self):
        row = {'nome': 'Farina', 'quantita': 600, 'unita': 'gr', 'contributi': '{"a":400,"b":200}'}
        e = sp.plan_edit(row, {'quantita': 300})
        self.assertEqual(json.loads(e['contributi']), {'a': 200, 'b': 100})

    def test_raggruppa_seguendo_ordine_categorie(self):
        g = sp.group_items([{'nome': 'a', 'categoria': 'Bevande'}, {'nome': 'b', 'categoria': 'Dispensa'},
                            {'nome': 'c', 'categoria': 'Zzz'}], SETTINGS)
        self.assertEqual([x['key'] for x in g], ['Dispensa', 'Bevande', 'Zzz'])

    def test_raggruppa_per_supermercato_e_categoria(self):
        rows = [{'nome': 'a', 'categoria': 'Bevande', 'supermercato': 'Lidl'},
                {'nome': 'b', 'categoria': 'Dispensa', 'supermercato': 'Lidl'},
                {'nome': 'c', 'categoria': 'Dispensa', 'supermercato': ''}]
        g = sp.group_nested(rows, SETTINGS)
        self.assertEqual({m['key']: [c['key'] for c in m['categories']] for m in g},
                         {'Lidl': ['Dispensa', 'Bevande'], 'Senza supermercato': ['Dispensa']})

    def test_acquistati_in_fondo(self):
        g = sp.group_items([{'nome': 'a', 'categoria': 'Dispensa', 'acquistato': True},
                            {'nome': 'b', 'categoria': 'Dispensa', 'acquistato': False}], SETTINGS)
        self.assertEqual([i['nome'] for i in g[0]['items']], ['b', 'a'])

    def test_search_past(self):
        hist = [{'nome': 'Funghi cardoncelli', 'categoria': 'Verdura'}, {'nome': 'Farina', 'categoria': 'Dispensa'}]
        self.assertEqual([x['nome'] for x in sp.search_past('cardon', SETTINGS, hist, [])], ['Funghi cardoncelli'])
        self.assertEqual([x['nome'] for x in sp.search_past('farin', SETTINGS, hist, [])], ['Farina'])
        self.assertEqual(sp.search_past('cardon', SETTINGS, hist, ['funghi Cardoncelli']), [])

    def test_plan_history(self):
        hist = [{'id': 'h1', 'nome': 'Farina', 'categoria': 'Dispensa', 'nota': '', 'supermercato': ''}]
        ops = sp.plan_history(hist, [
            {'nome': 'farina', 'categoria': 'Dispensa'},
            {'nome': 'Funghi cardoncelli', 'categoria': 'Verdura', 'nota': 'freschi'},
            {'nome': 'Funghi Cardoncelli', 'categoria': 'Verdura', 'nota': 'freschi'},
            {'nome': 'Sale', 'categoria': 'Altro', 'supermercato': 'Coop'},
            {'nome': 'Farina', 'categoria': 'Altro'},
        ])
        self.assertEqual([f"{o['op']}:{o['data']['nome']}" for o in ops],
                         ['create:Funghi cardoncelli', 'create:Sale', 'update:Farina'])


RECIPES = [
    {'id': 'p', 'titolo': 'Pappardelle al ragù', 'porzioni': 4, 'base': False},
    {'id': 'rag', 'titolo': 'Ragù', 'porzioni': 4, 'base': True},
    {'id': 'sof', 'titolo': 'Soffritto', 'porzioni': 2, 'base': 'TRUE'},
]
INGS = [
    {'id': '1', 'ricettaId': 'p', 'ingrediente': 'Pappardelle', 'quantita': 320, 'unita': 'gr'},
    {'id': '2', 'ricettaId': 'p', 'ingrediente': 'Vecchio nome', 'quantita': 1.5, 'unita': 'num.', 'preparazioneId': 'rag'},
    {'id': '3', 'ricettaId': 'rag', 'ingrediente': 'Carne macinata', 'quantita': 400, 'unita': 'gr'},
    {'id': '4', 'ricettaId': 'rag', 'ingrediente': 'Soffritto', 'quantita': 1, 'unita': 'num.', 'preparazioneId': 'sof'},
    {'id': '5', 'ricettaId': 'rag', 'ingrediente': 'Sale', 'quantita': '', 'unita': 'num.', 'nota': 'q.b.'},
    {'id': '6', 'ricettaId': 'sof', 'ingrediente': 'Carota', 'quantita': 100, 'unita': 'gr'},
]


class Recipes(unittest.TestCase):
    def test_liste_per_tipo(self):
        self.assertEqual([r['id'] for r in rc.list_recipes(RECIPES)], ['p'])
        self.assertEqual([r['id'] for r in rc.list_recipes(RECIPES, 'base')], ['rag', 'sof'])
        self.assertEqual(len(rc.list_recipes(RECIPES, 'all')), 3)

    def test_senza_flatten_titolo_aggiornato(self):
        d = rc.recipe_detail(RECIPES, INGS, 'p')
        self.assertEqual(d['ingredienti'][1]['nome'], 'Ragù')
        self.assertEqual(d['ingredienti'][1]['preparazioneId'], 'rag')

    def test_flatten_espande_e_moltiplica_per_le_dosi(self):
        d = rc.recipe_detail(RECIPES, INGS, 'p', flatten=True)
        self.assertEqual([(i['nome'], i['quantita']) for i in d['ingredienti']],
                         [('Pappardelle', 320), ('Carne macinata', 600), ('Carota', 150), ('Sale', '')])
        self.assertTrue(all(not i['preparazioneId'] for i in d['ingredienti']))

    def test_flatten_con_persone(self):
        d = rc.recipe_detail(RECIPES, INGS, 'p', persone=2, flatten=True)  # base 4 -> metà
        self.assertEqual([i['quantita'] for i in d['ingredienti']], [160, 300, 75, ''])

    def test_cicli_e_preparazioni_mancanti(self):
        ings = INGS + [
            {'id': '7', 'ricettaId': 'sof', 'ingrediente': 'Ragù', 'quantita': 1, 'unita': 'num.', 'preparazioneId': 'rag'},
            {'id': '8', 'ricettaId': 'p', 'ingrediente': 'Fantasma', 'quantita': 1, 'unita': 'num.', 'preparazioneId': 'nope'},
        ]
        d = rc.recipe_detail(RECIPES, ings, 'p', flatten=True)
        self.assertTrue(any(i['nome'] == 'Carota' for i in d['ingredienti']))
        fantasma = next(i for i in d['ingredienti'] if i['nome'] == 'Fantasma')
        self.assertEqual((fantasma['quantita'], fantasma['preparazioneId']), (1, ''))

    def test_scale_come_javascript(self):
        base = [{'nome': 'Farina', 'quantita': 200, 'unita': 'gr'}, {'nome': 'Uova', 'quantita': 2, 'unita': 'num.'},
                {'nome': 'Sale', 'quantita': '', 'unita': 'num.'}]
        r = rc.scale_ingredients(base, 2, 4)
        self.assertEqual([i['quantita'] for i in r], [400, 4, ''])
        r = rc.scale_ingredients(base, 4, 1)
        self.assertEqual([i['quantita'] for i in r], [50, 0.5, ''])

    def test_indice_e_ricerca_per_ingredienti(self):
        idx = rc.ingredient_index(RECIPES, INGS)
        for n in ('pappardelle', 'ragù', 'carne macinata', 'carota'):
            self.assertIn(n, idx['p'])
        items = rc.filter_recipes(rc.list_recipes(RECIPES, 'all'), idx, terms=['carota', 'carne'])
        self.assertEqual([(x['recipe']['id'], x['matched']) for x in items], [('rag', 2), ('p', 2)])
        one = rc.filter_recipes(rc.list_recipes(RECIPES, 'all'), idx, terms=['carota'])
        self.assertIn('sof', [x['recipe']['id'] for x in one])
        none = rc.filter_recipes(rc.list_recipes(RECIPES, 'all'), idx, terms=['carota', 'zzz'])
        self.assertEqual(none, [])
        by_title = rc.filter_recipes(rc.list_recipes(RECIPES, 'all'), idx, q='papp')
        self.assertEqual([x['recipe']['id'] for x in by_title], ['p'])

    def test_usages(self):
        self.assertEqual([u['id'] for u in rc.usages(RECIPES, INGS, 'rag')], ['p'])
        self.assertEqual([u['id'] for u in rc.usages(RECIPES, INGS, 'sof')], ['rag'])

    def test_steps_con_foto(self):
        recs = [{'id': 'a', 'titolo': 'T', 'porzioni': 2, 'procedimento': 'Uno\n\nDue', 'fotoStep': '["","http://f"]'}]
        d = rc.recipe_detail(recs, [], 'a')
        self.assertEqual(d['steps'], [{'testo': 'Uno', 'foto': ''}, {'testo': 'Due', 'foto': 'http://f'}])
        self.assertIsNone(rc.recipe_detail(recs, [], 'zz'))

    def test_clean_steps(self):
        self.assertEqual(rc.clean_steps([{'testo': ' a\nb ', 'foto': 'x'}, {'testo': '  '}]), [{'testo': 'a b', 'foto': 'x'}])


if __name__ == '__main__':
    unittest.main()
