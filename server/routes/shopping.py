"""Lista della spesa. Ogni scrittura è immediata e restituisce la vista aggiornata (stessi parametri della GET)."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

import db
import services
from auth import current_user

router = APIRouter(prefix='/api/shopping', tags=['spesa'], dependencies=[Depends(current_user)])


class ItemIn(BaseModel):
    nome: str
    quantita: float | str | None = None
    unita: str = 'num.'
    categoria: str = ''
    nota: str = ''
    supermercato: str = ''


class ItemPatch(BaseModel):
    """Solo i campi presenti vengono modificati."""
    nome: str | None = None
    quantita: float | str | None = None
    unita: str | None = None
    categoria: str | None = None
    nota: str | None = None
    supermercato: str | None = None
    acquistato: bool | None = None


def _view(cur, group_by, supermercato):
    return services.shopping_view(cur, group_by, supermercato)


@router.get('')
def get_shopping(groupBy: str = 'categoria', supermercato: str = ''):
    """Voci raggruppate per categoria o supermercato, oppure `nested` (supermercato > categoria), con contatori."""
    with db.connection() as conn, conn.cursor() as cur:
        return _view(cur, groupBy, supermercato)


@router.post('/items')
def add_item(body: ItemIn, groupBy: str = 'categoria', supermercato: str = ''):
    """Aggiunta manuale: si unisce a una voce non acquistata con lo stesso nome e unità compatibile."""
    if not body.nome.strip():
        raise HTTPException(400, 'Il nome è obbligatorio')
    with db.connection() as conn, conn.cursor() as cur:
        services.shopping_add(cur, [body.model_dump()], '', history=True)
        return _view(cur, groupBy, supermercato)


@router.patch('/items/{item_id}')
def edit_item(item_id: str, body: ItemPatch, groupBy: str = 'categoria', supermercato: str = ''):
    with db.connection() as conn, conn.cursor() as cur:
        services.shopping_edit(cur, item_id, body.model_dump(exclude_unset=True))
        return _view(cur, groupBy, supermercato)


@router.delete('/items/{item_id}')
def delete_item(item_id: str, groupBy: str = 'categoria', supermercato: str = ''):
    with db.connection() as conn, conn.cursor() as cur:
        services.shopping_delete(cur, item_id)
        return _view(cur, groupBy, supermercato)


@router.post('/clear-bought')
def clear_bought(groupBy: str = 'categoria', supermercato: str = ''):
    with db.connection() as conn, conn.cursor() as cur:
        services.shopping_clear_bought(cur)
        return _view(cur, groupBy, supermercato)


@router.get('/items/{item_id}')
def item_detail(item_id: str):
    """Voce con i pasti del planner che la compongono."""
    with db.connection() as conn, conn.cursor() as cur:
        return services.shopping_item_detail(cur, item_id)


@router.get('/suggest')
def suggest(q: str = ''):
    """Voci già in lista che contengono `q` e ingredienti usati in passato."""
    with db.connection() as conn, conn.cursor() as cur:
        return services.shopping_suggest(cur, q)
