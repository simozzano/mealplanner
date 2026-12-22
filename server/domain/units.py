"""Unità di misura, arrotondamenti e conversioni (porting di src/lib/shopping.js e recipes.js)."""
import json
import math
import re
import unicodedata

UNITS = ['gr', 'kg', 'ml', 'lt', 'num.']
UNIT_INFO = {
    'gr': ('mass', 1),
    'kg': ('mass', 1000),
    'ml': ('vol', 1),
    'lt': ('vol', 1000),
    'num.': ('count', 1),
}
ALIASES = {
    'g': 'gr', 'gr': 'gr', 'grammi': 'gr', 'grammo': 'gr',
    'kg': 'kg', 'kilo': 'kg', 'kili': 'kg', 'chilo': 'kg',
    'ml': 'ml', 'millilitri': 'ml',
    'l': 'lt', 'lt': 'lt', 'litri': 'lt', 'litro': 'lt',
    'num.': 'num.', 'num': 'num.', 'n': 'num.', 'pz': 'num.', 'pezzi': 'num.', 'pezzo': 'num.', '': 'num.',
}
_TRUE = {'true', '1', 'si', 'sì', 'yes'}
_FLOAT = re.compile(r'^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?')


def js_round(x):
    """Math.round di JavaScript (mezzi verso +inf), diverso dal round() di Python."""
    return math.floor(x + 0.5)


def round3(n):
    return js_round(n * 1000) / 1000


def num(v):
    """Come num() di shopping.js: parseFloat tollerante, 0 se non numerico."""
    if isinstance(v, bool):
        return 0
    if isinstance(v, (int, float)):
        return v if math.isfinite(v) else 0
    m = _FLOAT.match(str(v if v is not None else '').replace(',', '.'))
    return float(m.group(0)) if m else 0


def num_or_none(v):
    """Come num() di recipes.js: None se vuoto o non numerico."""
    if v is None or v == '' or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return v if math.isfinite(v) else None
    m = _FLOAT.match(str(v).replace(',', '.'))
    return float(m.group(0)) if m else None


def clean_num(n):
    """Float intero -> int, per risposte JSON più pulite (200.0 -> 200)."""
    return int(n) if isinstance(n, float) and n.is_integer() else n


def normalize_unit(u):
    return ALIASES.get(str('' if u is None else u).strip().lower(), 'num.')


def unit_family(u):
    return UNIT_INFO[normalize_unit(u)][0]


def compatible_units(a, b):
    return unit_family(a) == unit_family(b)


def convert(q, frm, to):
    """Converte fra unità della stessa famiglia; None se incompatibili."""
    f = UNIT_INFO[normalize_unit(frm)]
    t = UNIT_INFO[normalize_unit(to)]
    if f[0] != t[0]:
        return None
    return round3(num(q) * f[1] / t[1])


def format_qty(quantita, unita):
    """'1,5 kg' (>=1000 gr/ml mostrati in kg/lt)."""
    q = num(quantita)
    u = normalize_unit(unita)
    if u == 'gr' and q >= 1000:
        q, u = q / 1000, 'kg'
    if u == 'ml' and q >= 1000:
        q, u = q / 1000, 'lt'
    s = str(clean_num(round3(q))).replace('.', ',')
    return s if u == 'num.' else f'{s} {u}'


def round_qty(q, unita):
    if unita == 'num.':
        return js_round(q * 4) / 4  # quarti
    if q >= 10:
        return js_round(q)
    return js_round(q * 100) / 100


def is_bought(v):
    return v is True or str(v).strip().lower() in _TRUE


def name_key(n):
    return str('' if n is None else n).strip().lower()


def parse_json_obj(v):
    if isinstance(v, dict):
        return dict(v)
    try:
        o = json.loads(v or '{}')
        return o if isinstance(o, dict) else {}
    except (TypeError, ValueError):
        return {}


def sort_key(s):
    """Chiave di ordinamento senza maiuscole né accenti (approssima localeCompare('it'))."""
    t = unicodedata.normalize('NFD', str('' if s is None else s))
    return ''.join(c for c in t if not unicodedata.combining(c)).lower()
