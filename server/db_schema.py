"""Schema dati (equivalente dei fogli Google Sheet) e conversione dei valori.

Una sola fonte di verità: da ENTITIES si generano le tabelle (all'avvio) e la validazione dei dati.
Modulo senza dipendenze esterne, così è testabile senza database.
"""
import math
import uuid

TEXT, NUM, BOOL = 'text', 'num', 'bool'
SQL_TYPES = {TEXT: 'text', NUM: 'double precision', BOOL: 'boolean'}

# entità usata dal client -> (tabella, colonne escluso `id`)
ENTITIES = {
    'recipes': ('ricette', {
        'titolo': TEXT, 'tipo': TEXT, 'porzioni': NUM, 'procedimento': TEXT,
        'foto': TEXT, 'fonte': TEXT, 'fotoStep': TEXT,
        'base': BOOL,  # preparazione base (usabile come ingrediente di altre ricette)
    }),
    'recipeIngredients': ('ingredienti_ricetta', {
        'ricettaId': TEXT, 'ingrediente': TEXT, 'quantita': NUM, 'unita': TEXT, 'nota': TEXT,
        'preparazioneId': TEXT,  # se valorizzato, la riga è una preparazione base e quantita = dosi
    }),
    'shopping': ('spesa', {
        'nome': TEXT, 'categoria': TEXT, 'quantita': NUM, 'unita': TEXT, 'nota': TEXT,
        'supermercato': TEXT, 'acquistato': BOOL, 'origine': TEXT, 'contributi': TEXT,
    }),
    'planner': ('planner', {
        'data': TEXT, 'pasto': TEXT, 'ricettaId': TEXT, 'persone': NUM,
    }),
    'history': ('storico_ingredienti', {
        'nome': TEXT, 'categoria': TEXT, 'nota': TEXT, 'supermercato': TEXT,
    }),
    'appSettings': ('impostazioni_app', {
        'persona': TEXT, 'theme': TEXT,
        'giorniVisibili': NUM,      # giorni mostrati nel Piano: 7, 15 o 31
        'pastiPianificati': TEXT,   # pasti da pianificare ogni giorno (chiavi separate da virgola)
    }),
    'categories': ('impostazioni_categorie', {'nome': TEXT, 'emoji': TEXT}),
    'ingredients': ('impostazioni_ingredienti', {'nome': TEXT, 'categoria': TEXT, 'emoji': TEXT}),
    'stores': ('supermercati', {'nome': TEXT}),
    'mealTypes': ('impostazioni_tipipasto', {'nome': TEXT, 'colore': TEXT}),
}

# Impostazioni restituite in blocco da GET /api/settings: chiave client -> entità
SETTINGS = {
    'categorie': 'categories',
    'ingredienti': 'ingredients',
    'supermercati': 'stores',
    'tipiPasto': 'mealTypes',
}

_TRUE = {'true', '1', 'si', 'sì', 'yes'}


def q(name):
    """Identificatore SQL tra virgolette (i nomi vengono solo da ENTITIES, mai dall'input)."""
    return '"' + name + '"'


def ddl():
    """Istruzioni CREATE (idempotenti) per tutte le tabelle."""
    out = [
        """create table if not exists users (
            id uuid primary key default gen_random_uuid(),
            email text not null unique,
            password_hash text not null,
            created_at timestamptz not null default now()
        )""",
        """create table if not exists photos (
            id uuid primary key default gen_random_uuid(),
            mime text not null,
            data bytea not null,
            created_at timestamptz not null default now()
        )""",
    ]
    for table, cols in ENTITIES.values():
        defs = ', '.join(f'{q(c)} {SQL_TYPES[k]}' for c, k in cols.items())
        # seq conserva l'ordine di inserimento (come le righe di un foglio)
        out.append(
            f'create table if not exists {q(table)} '
            f'(id text primary key, seq bigint generated always as identity, {defs})'
        )
        # database creato con una versione precedente: aggiunge le colonne nuove
        for c, k in cols.items():
            out.append(f'alter table {q(table)} add column if not exists {q(c)} {SQL_TYPES[k]}')
    out.append('create index if not exists ingredienti_ricetta_ricetta on ingredienti_ricetta ("ricettaId")')
    out.append('create index if not exists planner_data on planner ("data")')
    return out


def to_db(kind, value):
    """Valore proveniente dal client -> valore da salvare. Lancia ValueError se non valido."""
    if kind == BOOL:
        if value is None or value == '':
            return False
        return value is True or str(value).strip().lower() in _TRUE
    if value is None or value == '':
        return None
    if kind == NUM:
        if isinstance(value, bool):
            raise ValueError('numero atteso')
        n = float(str(value).strip().replace(',', '.')) if isinstance(value, str) else float(value)
        if not math.isfinite(n):
            raise ValueError('numero non valido')
        return n
    if isinstance(value, (dict, list)):
        raise ValueError('testo atteso')
    return str(value)


def to_client(kind, value):
    """Valore dal database -> valore per il client (come lo restituiva il foglio: vuoto = '')."""
    if kind == BOOL:
        return bool(value)
    if value is None:
        return ''
    if kind == NUM:
        return int(value) if float(value).is_integer() else float(value)
    return value


def row_to_client(entity, row):
    cols = ENTITIES[entity][1]
    out = {'id': row['id']}
    for c, k in cols.items():
        out[c] = to_client(k, row[c])
    return out


def clean_data(entity, data):
    """Tiene solo le colonne note (le altre sono ignorate, come con le intestazioni del foglio)."""
    cols = ENTITIES[entity][1]
    out = {}
    for c, k in cols.items():
        if data is not None and c in data:
            try:
                out[c] = to_db(k, data[c])
            except ValueError as e:
                raise ValueError(f'{c}: {e}')
    return out


def new_id():
    return str(uuid.uuid4())
