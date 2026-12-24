"""Logica pura della lista della spesa (porting di src/lib/shopping.js).

Le righe sono dict nel formato del client (colonne della tabella `spesa`); `contributi` è una stringa JSON
{ origine: quantita } nell'unità della voce, la chiave "manuale" indica la parte inserita a mano.
"""
import json

from .units import (
    compatible_units, convert, is_bought, name_key, normalize_unit, num, parse_json_obj, round3, sort_key,
)

MANUALE = 'manuale'
DEFAULT_CATEGORIA = 'Altro'
FIELDS = ['nome', 'categoria', 'quantita', 'unita', 'nota', 'supermercato', 'acquistato', 'origine', 'contributi']
HISTORY_FIELDS = ['nome', 'categoria', 'nota', 'supermercato']


def _pick(row):
    return {f: row.get(f) for f in FIELDS}


def _origin_list(c):
    return ','.join(k for k in c if k != MANUALE)


def lookup_categoria(nome, settings, rows=()):
    """Categoria nota per un nome (impostazioni, poi voci già presenti)."""
    k = name_key(nome)
    if not k:
        return ''
    for i in (settings or {}).get('ingredienti', []):
        if name_key(i.get('nome')) == k and i.get('categoria'):
            return i['categoria']
    for r in rows:
        if name_key(r.get('nome')) == k and r.get('categoria'):
            return r['categoria']
    return ''


def plan_add(rows, settings, ingredienti, origine=''):
    """Pianifica l'aggiunta di ingredienti [{nome, quantita, unita, nota?, categoria?, supermercato?}].

    Ritorna (creates, updates): creates = righe nuove (con `tempId`), updates = [{id, data, row}].
    """
    work = [dict(r) for r in rows]
    touched = {}  # chiave (id|tempId) -> (row, is_new)
    tmp = 0
    key = origine or MANUALE

    for ing in ingredienti:
        nome = str(ing.get('nome') if ing.get('nome') is not None else '').strip()
        if not nome:
            continue
        unita = normalize_unit(ing.get('unita'))
        q = num(ing.get('quantita'))
        target = next(
            (r for r in work if not is_bought(r.get('acquistato')) and name_key(r.get('nome')) == name_key(nome)
             and compatible_units(r.get('unita'), unita)), None)
        if target is not None:
            add = convert(q, unita, target.get('unita'))
            c = parse_json_obj(target.get('contributi'))
            if not c and num(target.get('quantita')):
                c[MANUALE] = num(target.get('quantita'))  # riga storica
            c[key] = round3((c.get(key) or 0) + add)
            target['contributi'] = json.dumps(c)
            target['quantita'] = round3(num(target.get('quantita')) + add)
            target['origine'] = _origin_list(c)
            nota = ing.get('nota')
            if nota and nota not in str(target.get('nota') or ''):
                target['nota'] = f"{target['nota']}; {nota}" if target.get('nota') else nota
            if ing.get('supermercato') and not target.get('supermercato'):
                target['supermercato'] = ing['supermercato']
            tk = target.get('id') if target.get('id') is not None else target.get('tempId')
            touched[tk] = (target, 'tempId' in target)
        else:
            c = {key: q}
            tmp += 1
            row = {
                'tempId': f'tmp{tmp}',
                'nome': nome,
                'categoria': ing.get('categoria') or lookup_categoria(nome, settings, rows) or DEFAULT_CATEGORIA,
                'quantita': q,
                'unita': unita,
                'nota': ing.get('nota') or '',
                'supermercato': ing.get('supermercato') or '',
                'acquistato': False,
                'origine': _origin_list(c),
                'contributi': json.dumps(c),
            }
            work.append(row)
            touched[row['tempId']] = (row, True)

    creates, updates = [], []
    for row, is_new in touched.values():
        if is_new:
            creates.append(row)
        else:
            updates.append({'id': row['id'], 'data': _pick(row), 'row': row})
    return creates, updates


def plan_remove(rows, origine):
    """Rimuove i contributi di `origine` dalle voci non acquistate -> (updates, deletes)."""
    updates, deletes = [], []
    for r in rows:
        if is_bought(r.get('acquistato')):
            continue
        c = parse_json_obj(r.get('contributi'))
        if origine not in c:
            continue
        q = round3(max(0, num(r.get('quantita')) - num(c[origine])))
        del c[origine]
        remaining = sum(num(v) for v in c.values())
        if not c or (q <= 0 and remaining <= 0):
            deletes.append(r['id'])
        else:
            row = {**r, 'quantita': q, 'contributi': json.dumps(c), 'origine': _origin_list(c)}
            updates.append({'id': r['id'], 'data': _pick(row), 'row': row})
    return updates, deletes


def plan_edit(row, patch):
    """Modifica manuale di una voce: la differenza rispetto ai contributi del Planner diventa parte "manuale"."""
    nxt = {**row, **patch}
    nxt['unita'] = normalize_unit(nxt.get('unita'))
    nxt['quantita'] = num(nxt.get('quantita'))
    c = parse_json_obj(row.get('contributi'))
    old_unit = normalize_unit(row.get('unita'))
    if nxt['unita'] != old_unit:
        f = convert(1, old_unit, nxt['unita'])
        if f is None:
            c = {}
        else:
            c = {k: round3(num(v) * f) for k, v in c.items()}
    c.pop(MANUALE, None)
    others = sum(num(v) for v in c.values())
    manual = round3(nxt['quantita'] - others)
    if manual > 0:
        c[MANUALE] = manual
    elif manual < 0:  # quantità scesa sotto i contributi: riscala proporzionalmente
        k = nxt['quantita'] / others if others else 0
        c = {o: round3(v * k) for o, v in c.items()}
    nxt['contributi'] = json.dumps(c)
    nxt['origine'] = _origin_list(c)
    return nxt


def plan_history(history, items):
    """Operazioni per memorizzare `items` nello storico: crea i nomi nuovi, aggiorna i cambiati.

    -> [{'op': 'create', 'data'} | {'op': 'update', 'id', 'data'}]
    """
    by_name = {name_key(h.get('nome')): h for h in history}
    ops = []
    for it in items:
        k = name_key(it.get('nome'))
        if not k:
            continue
        data = {f: str(it.get(f) if it.get(f) is not None else '').strip() for f in HISTORY_FIELDS}
        cur = by_name.get(k)
        if cur is None:
            ops.append({'op': 'create', 'data': data})
            by_name[k] = {**data, 'id': None}
        elif cur.get('id') is not None and any(
                f != 'nome' and str(cur.get(f) if cur.get(f) is not None else '') != data[f] for f in HISTORY_FIELDS):
            ops.append({'op': 'update', 'id': cur['id'], 'data': data})
            by_name[k] = {**cur, **data}
    return ops


def search_past(q, settings, history, exclude_names=(), limit=6):
    """Ingredienti usati in passato che contengono `q` (storico + impostazioni), senza duplicati."""
    k = name_key(q)
    if not k:
        return []
    seen = {name_key(n) for n in exclude_names}
    pool = list(history) + [
        {'nome': i.get('nome'), 'categoria': i.get('categoria')} for i in (settings or {}).get('ingredienti', [])]
    out = []
    for h in pool:
        n = name_key(h.get('nome'))
        if k not in n or n in seen:
            continue
        seen.add(n)
        out.append(h)
    out.sort(key=lambda h: 0 if name_key(h.get('nome')).startswith(k) else 1)  # sort stabile
    return out[:limit]


def group_nested(rows, settings):
    """Supermercato -> categoria -> voci: [{key, categories: [{key, items}]}] (ordine delle impostazioni)."""
    return [{'key': m['key'], 'categories': group_items(m['items'], settings, 'categoria')}
            for m in group_items(rows, settings, 'supermercato')]


def group_items(rows, settings, by='categoria'):
    """Raggruppa per categoria (o supermercato) seguendo l'ordine delle impostazioni; ignote in coda."""
    groups = {}
    for r in rows:
        if by == 'supermercato':
            k = r.get('supermercato') or 'Senza supermercato'
        else:
            k = r.get('categoria') or DEFAULT_CATEGORIA
        groups.setdefault(k, []).append(r)
    order = [s['nome'] for s in (settings or {}).get('supermercati', [])] if by == 'supermercato' \
        else [c['nome'] for c in (settings or {}).get('categorie', [])]

    def gkey(k):
        return (order.index(k) if k in order else 999, sort_key(k))

    return [
        {
            'key': k,
            'items': sorted(groups[k], key=lambda r: (1 if is_bought(r.get('acquistato')) else 0,
                                                       sort_key(r.get('nome')))),
        }
        for k in sorted(groups, key=gkey)
    ]
