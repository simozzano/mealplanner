"""Azioni di dominio: leggono/scrivono il database usando la logica pura di `domain/`.

Ogni funzione riceve un cursore: la transazione è quella della richiesta (commit a fine richiesta, rollback su errore).
Le modifiche alla spesa sono serializzate con un lock di transazione, così due dispositivi non si sovrascrivono.
"""
import base64
import json
import re
import time

from fastapi import HTTPException

import db_schema as sch
import repo
from domain import recipes as rc
from domain import shopping as sp
from domain.units import is_bought, name_key, num_or_none, parse_json_obj

SHOPPING_LOCK = 727001
MEALS = ('colazione', 'pranzo', 'cena', 'snack')
SKIP = 'saltato'
ISO_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')
PHOTO_MIMES = {'image/jpeg', 'image/png', 'image/webp'}
MAX_PHOTO_BYTES = 5 * 1024 * 1024


def lock_shopping(cur):
    cur.execute('select pg_advisory_xact_lock(%s)', (SHOPPING_LOCK,))


def load_settings(cur):
    return {key: repo.op_list(cur, ent) for key, ent in sch.SETTINGS.items()}


# ---------------------------------------------------------------- foto

def store_photo(cur, data_url, base_url):
    """Salva un data URL immagine e ne restituisce l'URL pubblico."""
    head, _, b64 = data_url.partition(',')
    m = re.fullmatch(r'data:(image/[a-z]+);base64', head)
    if not m or m.group(1) not in PHOTO_MIMES:
        raise HTTPException(400, 'Foto non valida')
    if len(b64) > MAX_PHOTO_BYTES * 4 // 3:
        raise HTTPException(413, 'Foto troppo grande')
    try:
        raw = base64.b64decode(b64, validate=True)
    except ValueError:
        raise HTTPException(400, 'Foto non valida')
    cur.execute('insert into photos (mime, data) values (%s, %s) returning id', (m.group(1), raw))
    return f'{base_url}/api/photos/{cur.fetchone()["id"]}'


def photo_value(cur, value, base_url):
    """Un data URL viene salvato e sostituito dal suo URL; qualunque altro valore resta com'è."""
    value = value or ''
    return store_photo(cur, value, base_url) if value.startswith('data:') else value


# ---------------------------------------------------------------- spesa

def _shopping_out(row):
    return {**row, 'acquistato': is_bought(row.get('acquistato')), 'contributi': parse_json_obj(row.get('contributi'))}


def _write_plan(cur, creates, updates, deletes):
    for u in updates:
        repo.op_update(cur, 'shopping', u['id'], u['data'])
    for rid in deletes:
        repo.op_delete(cur, 'shopping', rid)
    return [repo.op_create(cur, 'shopping', {k: v for k, v in c.items() if k != 'tempId'}) for c in creates]


def record_history(cur, items):
    hist = repo.op_list(cur, 'history')
    for op in sp.plan_history(hist, items):
        if op['op'] == 'create':
            repo.op_create(cur, 'history', op['data'])
        else:
            repo.op_update(cur, 'history', op['id'], op['data'])


def shopping_add(cur, ingredienti, origine='', history=False):
    """Aggiunge/unisce ingredienti. Con `history` le voci nuove entrano nello storico (inserimento manuale)."""
    lock_shopping(cur)
    rows = repo.op_list(cur, 'shopping')
    creates, updates = sp.plan_add(rows, load_settings(cur), ingredienti, origine)
    created = _write_plan(cur, creates, updates, [])
    if history and created:
        record_history(cur, created)
    return created


def shopping_remove_origin(cur, origine):
    lock_shopping(cur)
    updates, deletes = sp.plan_remove(repo.op_list(cur, 'shopping'), origine)
    _write_plan(cur, [], updates, deletes)


def shopping_replace_origin(cur, origine, ingredienti, restrict_to_existing=False):
    """Sostituisce i contributi di `origine`. Con `restrict_to_existing` riaggiunge solo quelli già presenti."""
    lock_shopping(cur)
    rows = repo.op_list(cur, 'shopping')
    if restrict_to_existing:
        present = {name_key(r['nome']) for r in rows if origine in parse_json_obj(r.get('contributi'))}
        ingredienti = [i for i in ingredienti if name_key(i.get('nome')) in present]
    rem_updates, rem_deletes = sp.plan_remove(rows, origine)
    gone = set(rem_deletes)
    patched = {u['id']: u['row'] for u in rem_updates}
    after = [patched.get(r['id'], r) for r in rows if r['id'] not in gone]
    creates, add_updates = sp.plan_add(after, load_settings(cur), ingredienti, origine)
    merged = {u['id']: u for u in rem_updates}
    for u in add_updates:
        merged[u['id']] = u
    _write_plan(cur, creates, list(merged.values()), rem_deletes)


def shopping_edit(cur, item_id, patch):
    lock_shopping(cur)
    row = repo.op_get(cur, 'shopping', item_id)
    if not row:
        raise HTTPException(404, 'Elemento non trovato')
    if set(patch) <= {'acquistato'}:  # la sola spunta non tocca quantità né contributi
        return repo.op_update(cur, 'shopping', item_id, patch)
    nxt = sp.plan_edit(row, patch)
    return repo.op_update(cur, 'shopping', item_id, {f: nxt.get(f) for f in sp.FIELDS})


def shopping_delete(cur, item_id):
    lock_shopping(cur)
    row = repo.op_get(cur, 'shopping', item_id)
    if not row:
        raise HTTPException(404, 'Elemento non trovato')
    record_history(cur, [row])
    repo.op_delete(cur, 'shopping', item_id)


def shopping_clear_bought(cur):
    lock_shopping(cur)
    bought = [r for r in repo.op_list(cur, 'shopping') if is_bought(r.get('acquistato'))]
    if bought:
        record_history(cur, bought)
    for r in bought:
        repo.op_delete(cur, 'shopping', r['id'])


def shopping_view(cur, group_by='categoria', market=''):
    rows = repo.op_list(cur, 'shopping')
    settings = load_settings(cur)
    items = [_shopping_out(r) for r in rows]
    visible = [r for r in items if not market or name_key(r.get('supermercato')) == name_key(market)]
    markets = list(dict.fromkeys(
        [s['nome'] for s in settings['supermercati']] + [r['supermercato'] for r in items if r.get('supermercato')]))
    return {
        'groups': sp.group_nested(visible, settings) if group_by == 'nested' else sp.group_items(visible, settings, group_by),
        'boughtCount': sum(1 for r in items if r['acquistato']),
        'markets': markets,
        'count': len(items),
    }


def shopping_item_detail(cur, item_id):
    """Voce con i contributi risolti in pasti del planner."""
    row = repo.op_get(cur, 'shopping', item_id)
    if not row:
        raise HTTPException(404, 'Elemento non trovato')
    item = _shopping_out(row)
    planner = {f'planner:{p["id"]}': p for p in repo.op_list(cur, 'planner')}
    titles = {str(r['id']): r.get('titolo') for r in repo.op_list(cur, 'recipes')}
    meals = []
    for key, qty in item['contributi'].items():
        if key == sp.MANUALE:
            continue
        p = planner.get(key)
        meals.append({
            'key': key, 'quantita': qty, 'pasto': p['pasto'] if p else None, 'data': p['data'][:10] if p else None,
            'persone': p['persone'] if p else None, 'ricettaId': p['ricettaId'] if p else None,
            'ricetta': (titles.get(str(p['ricettaId'])) or 'Ricetta eliminata') if p else None,
        })
    meals.sort(key=lambda m: m['data'] or '9')
    return {'item': item, 'meals': meals, 'manuale': item['contributi'].get(sp.MANUALE)}


def shopping_suggest(cur, q, limit=8):
    rows = repo.op_list(cur, 'shopping')
    key = name_key(q)
    matches = [_shopping_out(r) for r in rows if key and key in name_key(r['nome'])][:6]
    past = sp.search_past(q, load_settings(cur), repo.op_list(cur, 'history'), [r['nome'] for r in rows],
                          max(0, limit - len(matches)))
    return {'matches': matches, 'past': past}


# ---------------------------------------------------------------- ricette

def _recipes_and_ings(cur):
    return repo.op_list(cur, 'recipes'), repo.op_list(cur, 'recipeIngredients')


# Cache in memoria di ricette, indice ingredienti e riassunti: calcolarli a ogni ricerca è lento.
# Si azzera alle scritture dell'app; la scadenza copre gli inserimenti fatti direttamente via SQL.
RECIPE_CACHE_TTL = 120
_recipe_cache = {}


def invalidate_recipe_cache():
    _recipe_cache.clear()


def _cached_recipes(cur):
    c = _recipe_cache.get('v')
    if c and time.monotonic() - c['t'] < RECIPE_CACHE_TTL:
        return c
    recipes, ings = _recipes_and_ings(cur)
    index = rc.ingredient_index(recipes, ings)
    normalized = rc.list_recipes(recipes, 'all')
    c = {'t': time.monotonic(), 'recipes': normalized, 'index': index,
         'summaries': {str(r['id']): rc.summary(r) for r in normalized}}
    _recipe_cache['v'] = c
    return c


def recipe_list(cur, kind='ricette', q='', terms=(), tipo='', limit=20, offset=0):
    """Una pagina di ricette: {items, total, limit, offset}; `total` = risultati complessivi del filtro."""
    c = _cached_recipes(cur)
    pool = [r for r in c['recipes'] if kind == 'all' or (kind == 'base') == r['base']]
    items = rc.filter_recipes(pool, c['index'], q=q, terms=terms)
    if tipo and kind != 'base':
        items = [x for x in items if x['recipe'].get('tipo') == tipo]
    page = items[offset:offset + limit]
    return {'items': [{**x, 'recipe': c['summaries'][str(x['recipe']['id'])]} for x in page],
            'total': len(items), 'limit': limit, 'offset': offset}


def recipe_summaries(cur, ids):
    """id -> {titolo, foto} per arricchire altre viste (es. pasti del planner)."""
    s = _cached_recipes(cur)['summaries']
    return {str(i): {'titolo': s[str(i)].get('titolo'), 'foto': s[str(i)].get('foto', '')} for i in ids if str(i) in s}


def recipe_get(cur, rid, persone=None, flatten=False):
    recipes, ings = _recipes_and_ings(cur)
    d = rc.recipe_detail(recipes, ings, rid, persone=persone, flatten=flatten)
    if d is None:
        raise HTTPException(404, 'Ricetta non trovata')
    return d


def _creates_cycle(by_recipe, rid, prep_ids):
    """True se collegare `prep_ids` a `rid` farebbe tornare la preparazione su sé stessa."""
    seen, stack = set(), list(prep_ids)
    while stack:
        p = str(stack.pop())
        if p == str(rid):
            return True
        if p in seen:
            continue
        seen.add(p)
        stack.extend(i['preparazioneId'] for i in map(rc.norm_ing, by_recipe.get(p, [])) if i['preparazioneId'])
    return False


def recipe_save(cur, rid, body, base_url):
    titolo = (body.titolo or '').strip()
    if not titolo:
        raise HTTPException(400, 'Il titolo è obbligatorio')
    recipes, ings = _recipes_and_ings(cur)
    if rid and not any(str(r['id']) == str(rid) for r in recipes):
        raise HTTPException(404, 'Ricetta non trovata')
    by_id = rc.index_by_id(recipes)
    lines = [i for i in body.ingredienti if (i.nome or '').strip()]
    prep_ids = [i.preparazioneId for i in lines if i.preparazioneId]
    for pid in prep_ids:
        if pid not in by_id or not rc.is_base(by_id[pid]):
            raise HTTPException(400, 'Preparazione base non trovata')
        if rid and str(pid) == str(rid):
            raise HTTPException(400, 'Una preparazione non può contenere sé stessa')
    if rid and _creates_cycle(rc.group_by_recipe(ings), rid, prep_ids):
        raise HTTPException(400, 'Le preparazioni base si richiamano a vicenda')

    steps = rc.clean_steps([s.model_dump() for s in body.steps])
    step_photos = [photo_value(cur, s['foto'], base_url) for s in steps]
    data = {
        'titolo': titolo,
        'tipo': '' if body.base else body.tipo or '',
        'base': bool(body.base),
        'porzioni': num_or_none(body.porzioni) or 1,
        'procedimento': '\n'.join(s['testo'] for s in steps),
        'foto': photo_value(cur, body.foto, base_url),
        'fonte': body.fonte or '',
        'fotoStep': json.dumps(step_photos) if any(step_photos) else '',
    }
    if rid:
        saved = repo.op_update(cur, 'recipes', rid, data)
        repo.delete_where(cur, 'recipeIngredients', 'ricettaId', rid)
    else:
        saved = repo.op_create(cur, 'recipes', data)
    for i in lines:
        repo.op_create(cur, 'recipeIngredients', {
            'ricettaId': saved['id'],
            'ingrediente': i.nome.strip(),
            'quantita': num_or_none(i.quantita) if num_or_none(i.quantita) is not None else '',
            'unita': 'num.' if i.preparazioneId else i.unita or 'num.',
            'nota': i.nota or '',
            'preparazioneId': i.preparazioneId or '',
        })
    return recipe_get(cur, saved['id'])


def recipe_delete(cur, rid):
    recipes, ings = _recipes_and_ings(cur)
    if not any(str(r['id']) == str(rid) for r in recipes):
        raise HTTPException(404, 'Ricetta non trovata')
    used = rc.usages(recipes, ings, rid)
    if used:
        raise HTTPException(409, 'Usata come preparazione in: ' + ', '.join(u['titolo'] for u in used)
                            + '. Rimuovila prima da queste ricette.')
    repo.delete_where(cur, 'recipeIngredients', 'ricettaId', rid)
    repo.op_delete(cur, 'recipes', rid)


# ---------------------------------------------------------------- planner

def _meal_ingredients(cur, ricetta_id, persone):
    recipes, ings = _recipes_and_ings(cur)
    d = rc.recipe_detail(recipes, ings, ricetta_id, persone=persone, flatten=True)
    if d is None:
        raise HTTPException(404, 'Ricetta non trovata')
    if d['base']:
        raise HTTPException(400, 'Una preparazione base non si può pianificare')
    return d['ingredienti']


def planner_list(cur, start=None, end=None):
    rows = repo.op_list(cur, 'planner')
    rows = [r for r in rows if (not start or r['data'][:10] >= start) and (not end or r['data'][:10] <= end)]
    info = recipe_summaries(cur, {r['ricettaId'] for r in rows if r.get('ricettaId')})
    return [{**r, 'ricetta': info.get(str(r.get('ricettaId')))} for r in rows]


def meal_add(cur, data, pasto, ricetta_id, persone, ingredienti=None):
    if not ISO_RE.match(data or ''):
        raise HTTPException(400, 'Data non valida')
    if pasto not in MEALS:
        raise HTTPException(400, 'Pasto non valido')
    scaled = ingredienti if ingredienti is not None else _meal_ingredients(cur, ricetta_id, persone)
    if ingredienti is not None:
        _meal_ingredients(cur, ricetta_id, persone)  # verifica che la ricetta esista e sia pianificabile
    row = repo.op_create(cur, 'planner', {'data': data, 'pasto': pasto, 'ricettaId': ricetta_id, 'persone': persone})
    shopping_add(cur, scaled, f'planner:{row["id"]}')
    return row


def meal_update(cur, meal_id, ricetta_id, persone):
    row = repo.op_get(cur, 'planner', meal_id)
    if not row or row['pasto'] == SKIP:
        raise HTTPException(404, 'Pasto non trovato')
    scaled = _meal_ingredients(cur, ricetta_id, persone)
    keep = str(ricetta_id) == str(row['ricettaId'])
    updated = repo.op_update(cur, 'planner', meal_id, {'ricettaId': ricetta_id, 'persone': persone})
    shopping_replace_origin(cur, f'planner:{meal_id}', scaled, restrict_to_existing=keep)
    return updated


def meal_remove(cur, meal_id):
    row = repo.op_get(cur, 'planner', meal_id)
    if not row:
        raise HTTPException(404, 'Pasto non trovato')
    shopping_remove_origin(cur, f'planner:{meal_id}')
    repo.op_delete(cur, 'planner', meal_id)


def day_set_skipped(cur, iso, skipped):
    if not ISO_RE.match(iso or ''):
        raise HTTPException(400, 'Data non valida')
    marks = [r for r in repo.op_list(cur, 'planner') if r['pasto'] == SKIP and r['data'][:10] == iso]
    if skipped and not marks:
        repo.op_create(cur, 'planner', {'data': iso, 'pasto': SKIP, 'ricettaId': '', 'persone': ''})
    if not skipped:
        for m in marks:
            repo.op_delete(cur, 'planner', m['id'])
