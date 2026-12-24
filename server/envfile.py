"""Carica `server/.env.<APP_ENV>` (default: development) se esiste.

Le variabili già presenti nell'ambiente hanno la precedenza: su Render, dove si impostano dal pannello e il file
non c'è, non cambia nulla. Va importato prima degli altri moduli (alcuni leggono l'ambiente all'import).
"""
import os
from pathlib import Path

APP_ENV = os.environ.get('APP_ENV', 'development')


def load(path=None):
    path = Path(path) if path else Path(__file__).with_name(f'.env.{APP_ENV}')
    if not path.is_file():
        return None
    for line in path.read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, _, value = line.partition('=')
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in '"\'':
            value = value[1:-1]
        os.environ.setdefault(key.strip(), value)
    return path


LOADED = load()
