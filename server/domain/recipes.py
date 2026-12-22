"""Logica pura delle ricette (porting di src/lib/recipes.js).

Righe nel formato del client: ricette (id, titolo, tipo, porzioni, procedimento, foto, fonte, fotoStep, base) e
ingredienti (id, ricettaId, ingrediente, quantita, unita, nota, preparazioneId).
Una riga con `preparazioneId` è una preparazione base e `quantita` sono le dosi (1 = come scritta).
"""
import json

from .units import clean_num, num_or_none, round_qty, sort_key

_TRUE = {'true', '1', 'si', 'sì', 'yes'}


def is_base(r):
    v = (r or {}).get('base')
    return v is True or str('' if v is None else v).strip().lower() in _TRUE


def norm_recipe(r):
    return {**r, 'porzioni': num_or_none(r.get('porzioni')) or 1, 'base': is_base(r)}


def norm_ing(r):
    q = num_or_none(r.get('quantita'))
    return {
        'nome': str(r.get('ingrediente') if r.get('ingrediente') is not None else ''),
        'quantita': '' if q is None else q,
        'unita': r.get('unita') or 'num.',
        'nota': r.get('nota') or '',
        'preparazioneId': str(r['preparazioneId']) if r.get('preparazioneId') else '',
    }


def split_steps(procedimento):
    return [s.strip() for s in str(procedimento or '').split('\n') if s.strip()]


def parse_step_photos(foto_step):
    try:
        a = json.loads(foto_step or '[]')
        return a if isinstance(a, list) else []
    except (TypeError, ValueError):
        return []


def group_by_recipe(ings):
    by = {}
    for i in ings:
        by.setdefault(str(i.get('ricettaId')), []).append(i)
    return by


def index_by_id(recipes):
    return {str(r['id']): r for r in recipes}


def flatten_ingredients(recipe_id, by_recipe, by_id, factor=1, trail=None):
    """Ingredienti con le preparazioni base espanse (quantità moltiplicate per le dosi).

    Cicli e preparazioni mancanti non vengono espansi: la riga resta un ingrediente semplice.
    """
    trail = trail if trail is not None else [str(recipe_id)]
    out = []
    for row in by_recipe.get(str(recipe_id), []):
        ing = norm_ing(row)
        prep = by_id.get(ing['preparazioneId']) if ing['preparazioneId'] else None
        if prep is not None and str(prep['id']) not in trail:
            dose = ing['quantita'] if isinstance(ing['quantita'], (int, float)) else 1
            out.extend(flatten_ingredients(prep['id'], by_recipe, by_id, factor * dose, trail + [str(prep['id'])]))
        else:
            q = ing['quantita'] * factor if isinstance(ing['quantita'], (int, float)) else ''
            out.append({**ing, 'quantita': q, 'preparazioneId': ''})
    return out


def scale_ingredients(ingredienti, porzioni_base, persone):
    """Scala le quantità da `porzioni_base` a `persone`; quelle vuote restano vuote."""
    base = num_or_none(porzioni_base) or 1
    p = num_or_none(persone) or base
    f = p / base
    out = []
    for i in ingredienti or []:
        q = num_or_none(i.get('quantita'))
        out.append({**i, 'quantita': '' if q is None else clean_num(round_qty(q * f, i.get('unita')))})
    return out


def ingredient_index(recipes, ings):
    """ricettaId -> nomi ingredienti in minuscolo (include quelli delle preparazioni e i loro titoli)."""
    by_recipe = group_by_recipe(ings)
    by_id = index_by_id(recipes)
    index = {}
    for r in recipes:
        names = []
        seen = set()

        def add(n):
            n = str(n).strip().lower()
            if n and n not in seen:
                seen.add(n)
                names.append(n)

        for i in by_recipe.get(str(r['id']), []):
            n = norm_ing(i)
            if n['preparazioneId'] and n['preparazioneId'] in by_id:
                add(by_id[n['preparazioneId']].get('titolo'))
        for i in flatten_ingredients(r['id'], by_recipe, by_id):
            add(i['nome'])
        if names:
            index[str(r['id'])] = names
    return index


def _term_matches(name, term):
    return term in name or (len(name) >= 3 and name in term)


def filter_recipes(recipes, index, q='', terms=()):
    """Filtra per titolo (`q`) e/o ingredienti disponibili (`terms`) -> [{recipe, matched, total}]."""
    query = (q or '').strip().lower()
    ts = [t.strip().lower() for t in terms if t and t.strip()]
    items = []
    for recipe in recipes:
        if query and query not in str(recipe.get('titolo') or '').lower():
            continue
        names = index.get(str(recipe['id']), [])
        matched = sum(1 for t in ts if any(_term_matches(n, t) for n in names)) if ts else 0
        items.append({'recipe': recipe, 'matched': matched, 'total': len(names)})
    if not ts:
        return items
    items = [x for x in items if x['matched'] == len(ts)]  # tutti gli ingredienti richiesti (AND)
    items.sort(key=lambda x: (-x['matched'], x['total']))
    return items


def usages(recipes, ings, prep_id):
    """Ricette che usano la preparazione `prep_id` -> [{id, titolo, base}] ordinate per titolo."""
    ids = {str(i['ricettaId']) for i in ings if str(i.get('preparazioneId') or '') == str(prep_id)}
    out = [{'id': r['id'], 'titolo': r.get('titolo'), 'base': is_base(r)} for r in recipes if str(r['id']) in ids]
    out.sort(key=lambda u: sort_key(u['titolo']))
    return out


def summary(r):
    """Campi leggeri per gli elenchi (senza procedimento né foto degli step)."""
    return {k: r.get(k) for k in ('id', 'titolo', 'tipo', 'porzioni', 'foto', 'fonte', 'base')}


def list_recipes(recipes, kind='ricette'):
    rows = [norm_recipe(r) for r in recipes]
    rows = [r for r in rows if kind == 'all' or (kind == 'base') == r['base']]
    rows.sort(key=lambda r: sort_key(r.get('titolo')))
    return rows


def recipe_detail(recipes, ings, recipe_id, persone=None, flatten=False):
    """Ricetta con ingredienti, passi e usi; con `persone` le quantità sono scalate. None se assente."""
    by_id = index_by_id(recipes)
    r = by_id.get(str(recipe_id))
    if r is None:
        return None
    rec = norm_recipe(r)
    by_recipe = group_by_recipe(ings)
    if flatten:
        ingredienti = flatten_ingredients(rec['id'], by_recipe, by_id)
    else:
        ingredienti = []
        for i in map(norm_ing, by_recipe.get(str(rec['id']), [])):
            prep = by_id.get(i['preparazioneId']) if i['preparazioneId'] else None
            # titolo sempre aggiornato; se la preparazione non esiste più la riga torna un ingrediente semplice
            ingredienti.append({**i, 'nome': str(prep.get('titolo'))} if prep else {**i, 'preparazioneId': ''})
    if persone is not None:
        ingredienti = scale_ingredients(ingredienti, rec['porzioni'], persone)
    else:
        ingredienti = [{**i, 'quantita': clean_num(i['quantita'])} for i in ingredienti]
    photos = parse_step_photos(rec.get('fotoStep'))
    steps = [{'testo': t, 'foto': (photos[k] if k < len(photos) else '') or ''}
             for k, t in enumerate(split_steps(rec.get('procedimento')))]
    return {
        'id': rec['id'], 'titolo': rec.get('titolo') or '', 'tipo': rec.get('tipo') or '', 'porzioni': clean_num(rec['porzioni']),
        'base': rec['base'], 'foto': rec.get('foto') or '', 'fonte': rec.get('fonte') or '',
        'steps': steps, 'ingredienti': ingredienti, 'usedIn': usages(recipes, ings, rec['id']),
    }


def clean_steps(steps):
    """Passi da salvare: testo su una riga sola, senza passi vuoti -> [{testo, foto}]."""
    import re
    out = []
    for s in steps or []:
        testo = re.sub(r'\s*\n+\s*', ' ', str((s or {}).get('testo') or '')).strip()
        if testo:
            out.append({'testo': testo, 'foto': (s or {}).get('foto') or ''})
    return out
