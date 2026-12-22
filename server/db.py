"""Pool di connessioni PostgreSQL."""
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

import db_schema as sch

pool: ConnectionPool = None


def open_pool(url):
    global pool
    # prepare_threshold=None: compatibile con il pooler di Neon (pgbouncer, niente prepared statements)
    pool = ConnectionPool(
        url, min_size=1, max_size=5, open=False,
        kwargs={'row_factory': dict_row, 'prepare_threshold': None},
        check=ConnectionPool.check_connection,
    )
    pool.open(wait=True, timeout=30)
    with pool.connection() as conn:
        for stmt in sch.ddl():
            conn.execute(stmt)


def close_pool():
    if pool:
        pool.close()


def connection():
    """Connessione dal pool: `with connection() as conn, conn.cursor() as cur:` = una transazione."""
    return pool.connection()
