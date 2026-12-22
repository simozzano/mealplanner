"""Accesso generico alle tabelle (righe nel formato del client) usato dai servizi."""
from fastapi import HTTPException
from psycopg import errors

import db_schema as sch


def _table(entity):
    if entity not in sch.ENTITIES:
        raise HTTPException(404, f'Entità sconosciuta: {entity}')
    return sch.ENTITIES[entity][0]


def _clean(entity, data):
    try:
        return sch.clean_data(entity, data)
    except ValueError as e:
        raise HTTPException(400, str(e))


def op_list(cur, entity):
    cur.execute(f'select * from {sch.q(_table(entity))} order by seq')
    return [sch.row_to_client(entity, r) for r in cur.fetchall()]


def op_get(cur, entity, rid):
    cur.execute(f'select * from {sch.q(_table(entity))} where id = %s', (str(rid),))
    row = cur.fetchone()
    return sch.row_to_client(entity, row) if row else None


def op_create(cur, entity, data):
    table = _table(entity)
    vals = _clean(entity, data)
    rid = str((data or {}).get('id') or sch.new_id())
    cols = ['id'] + list(vals)
    sql = (f'insert into {sch.q(table)} ({", ".join(sch.q(c) for c in cols)}) '
           f'values ({", ".join(["%s"] * len(cols))}) returning *')
    try:
        cur.execute(sql, [rid] + list(vals.values()))
    except errors.UniqueViolation:
        raise HTTPException(409, 'Elemento già esistente')
    return sch.row_to_client(entity, cur.fetchone())


def op_update(cur, entity, rid, data):
    table = _table(entity)
    vals = _clean(entity, data)
    if vals:
        sets = ', '.join(f'{sch.q(c)} = %s' for c in vals)
        cur.execute(f'update {sch.q(table)} set {sets} where id = %s returning *', list(vals.values()) + [str(rid)])
    else:
        cur.execute(f'select * from {sch.q(table)} where id = %s', (str(rid),))
    row = cur.fetchone()
    if not row:
        raise HTTPException(404, 'Elemento non trovato')
    return sch.row_to_client(entity, row)


def op_delete(cur, entity, rid):
    cur.execute(f'delete from {sch.q(_table(entity))} where id = %s', (str(rid),))
    if not cur.rowcount:
        raise HTTPException(404, 'Elemento non trovato')


def delete_where(cur, entity, column, value):
    """Elimina le righe con `column` = value (colonna tra quelle note dell'entità)."""
    table, cols = sch.ENTITIES[entity]
    if column not in cols:
        raise ValueError(column)
    cur.execute(f'delete from {sch.q(table)} where {sch.q(column)} = %s', (str(value),))
