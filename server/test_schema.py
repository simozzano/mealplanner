import unittest

import db_schema as sch
from security import hash_password, verify_password


class ToDb(unittest.TestCase):
    def test_numeri(self):
        self.assertEqual(sch.to_db(sch.NUM, '1,5'), 1.5)
        self.assertEqual(sch.to_db(sch.NUM, 200), 200.0)
        self.assertIsNone(sch.to_db(sch.NUM, ''))
        self.assertIsNone(sch.to_db(sch.NUM, None))

    def test_numeri_non_validi(self):
        for bad in ('abc', True, float('nan'), 'inf'):
            with self.assertRaises(ValueError):
                sch.to_db(sch.NUM, bad)

    def test_bool(self):
        for v in (True, 'TRUE', 'true', 1, '1', 'sì'):
            self.assertTrue(sch.to_db(sch.BOOL, v), v)
        for v in (False, '', None, 'false', 0):
            self.assertFalse(sch.to_db(sch.BOOL, v), v)

    def test_testo(self):
        self.assertIsNone(sch.to_db(sch.TEXT, ''))
        self.assertEqual(sch.to_db(sch.TEXT, 5), '5')
        with self.assertRaises(ValueError):
            sch.to_db(sch.TEXT, {'a': 1})


class ToClient(unittest.TestCase):
    def test_vuoti_come_il_foglio(self):
        self.assertEqual(sch.to_client(sch.TEXT, None), '')
        self.assertEqual(sch.to_client(sch.NUM, None), '')
        self.assertIs(sch.to_client(sch.BOOL, None), False)

    def test_numeri(self):
        self.assertEqual(sch.to_client(sch.NUM, 2.0), 2)
        self.assertEqual(sch.to_client(sch.NUM, 0.5), 0.5)


class CleanData(unittest.TestCase):
    def test_ignora_colonne_sconosciute_e_id(self):
        out = sch.clean_data('shopping', {'id': 'x', 'nome': 'Latte', 'quantita': '2', 'boh': 1})
        self.assertEqual(out, {'nome': 'Latte', 'quantita': 2.0})

    def test_errore_indica_la_colonna(self):
        with self.assertRaisesRegex(ValueError, 'quantita'):
            sch.clean_data('shopping', {'quantita': 'molto'})


class Ddl(unittest.TestCase):
    def test_tutte_le_tabelle(self):
        sql = '\n'.join(sch.ddl())
        for table, _ in sch.ENTITIES.values():
            self.assertIn(f'"{table}"', sql)
        self.assertIn('"fotoStep"', sql)
        self.assertIn('add column if not exists "preparazioneId"', sql)
        self.assertIn('add column if not exists "base"', sql)


class Password(unittest.TestCase):
    def test_hash_e_verifica(self):
        h = hash_password('segreta123')
        self.assertTrue(verify_password('segreta123', h))
        self.assertFalse(verify_password('altra', h))
        self.assertNotEqual(h, hash_password('segreta123'))

    def test_hash_malformato(self):
        self.assertFalse(verify_password('x', 'non-un-hash'))


if __name__ == '__main__':
    unittest.main()
