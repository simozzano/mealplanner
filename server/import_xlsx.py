"""Importa mock/mock.xlsx (export del Google Sheet) in PostgreSQL.

Uso (dalla cartella server):
    pip install openpyxl "psycopg[binary]"
    set DATABASE_URL=postgresql://...        (PowerShell: $env:DATABASE_URL="...")
    python import_xlsx.py ../mock/mock.xlsx [--wipe]

Si rifiuta di scrivere se le tabelle contengono già dati, a meno di --wipe (che le svuota prima).
Gli id originali (r1, i1, uuid...) vengono conservati, così i riferimenti ricettaId restano validi.
"""
import os
import envfile  # noqa: F401  (carica .env.<APP_ENV>)
import sys
from datetime import date, datetime

import openpyxl
import psycopg

import db_schema as sch

# entità -> nome del foglio
SHEETS = {
    'recipes': 'Ricette',
    'recipeIngredients': 'Ingredienti_Ricetta',
    'shopping': 'Spesa',
    'planner': 'Planner',
    'history': 'Storico_Ingredienti',
    'appSettings': 'Impostazioni_App',
    'categories': 'Impostazioni_Categorie',
    'ingredients': 'Impostazioni_Ingredienti',
    'stores': 'Supermercati',
    'mealTypes': 'Impostazioni_TipiPasto',
}


def cell(kind, v):
    if isinstance(v, (datetime, date)):
        return v.strftime('%Y-%m-%d')  # le date del Planner sono salvate come YYYY-MM-DD
    if kind == sch.TEXT and isinstance(v, float) and v.is_integer():
        v = int(v)
    return sch.to_db(kind, v)


def read_sheet(wb, name):
    if name not in wb.sheetnames:
        print(f'  (foglio {name} assente, saltato)')
        return []
    rows = list(wb[name].iter_rows(values_only=True))
    if not rows:
        return []
    header = list(rows[0])
    return [dict(zip(header, r)) for r in rows[1:] if any(c not in (None, '') for c in r)]


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    wipe = '--wipe' in sys.argv
    if len(args) != 1 or not os.environ.get('DATABASE_URL'):
        sys.exit(__doc__)
    wb = openpyxl.load_workbook(args[0], data_only=True)

    with psycopg.connect(os.environ['DATABASE_URL'], prepare_threshold=None) as conn:
        for stmt in sch.ddl():
            conn.execute(stmt)
        tables = [sch.ENTITIES[e][0] for e in SHEETS]
        filled = [t for t in tables if conn.execute(f'select 1 from {sch.q(t)} limit 1').fetchone()]
        if filled and not wipe:
            sys.exit(f'Tabelle già popolate ({", ".join(filled)}). Usa --wipe per svuotarle e reimportare.')
        if wipe:
            conn.execute('truncate ' + ', '.join(sch.q(t) for t in tables))

        for entity, sheet in SHEETS.items():
            table, cols = sch.ENTITIES[entity]
            rows = read_sheet(wb, sheet)
            names = ['id'] + list(cols)
            sql = (f'insert into {sch.q(table)} ({", ".join(sch.q(c) for c in names)}) '
                   f'values ({", ".join(["%s"] * len(names))})')
            seen = set()
            for r in rows:
                raw_id = r.get('id')
                if isinstance(raw_id, float) and raw_id.is_integer():
                    raw_id = int(raw_id)
                rid = str(raw_id) if raw_id not in (None, '') else sch.new_id()
                if rid in seen:
                    print(f'  ATTENZIONE {sheet}: id duplicato {rid}, riga saltata')
                    continue
                seen.add(rid)
                conn.execute(sql, [rid] + [cell(k, r.get(c)) for c, k in cols.items()])
            print(f'{sheet}: {len(seen)} righe')
    print('Import completato.')


if __name__ == '__main__':
    main()
