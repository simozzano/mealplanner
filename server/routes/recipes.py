import os
import re

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import BaseModel

import db
import services
from auth import current_user

router = APIRouter(prefix='/api', tags=['ricette'], dependencies=[Depends(current_user)])
PUBLIC_URL = os.environ.get('PUBLIC_URL', '').rstrip('/')


def public_base(request: Request):
    return PUBLIC_URL or str(request.base_url).rstrip('/')


class IngredientIn(BaseModel):
    nome: str = ''
    quantita: float | str | None = None
    unita: str = 'num.'
    nota: str = ''
    preparazioneId: str = ''  # se valorizzato la riga è una preparazione base e `quantita` sono le dosi


class StepIn(BaseModel):
    testo: str = ''
    foto: str = ''  # URL oppure data URL (viene salvato dal server)


class RecipeIn(BaseModel):
    titolo: str
    tipo: str = ''
    porzioni: float | str | None = 1
    fonte: str = ''
    foto: str = ''
    base: bool = False
    steps: list[StepIn] = []
    ingredienti: list[IngredientIn] = []


@router.get('/recipes')
def list_recipes(kind: str = 'ricette', q: str = '', ingredienti: str = '', tipo: str = '',
                 limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0)):
    """Pagina di ricette (kind: ricette|base|all); `ingredienti` = elenco separato da virgole, le ricette devono contenerli tutti."""
    terms = [t for t in re.split(r'[,;]', ingredienti) if t.strip()]
    with db.connection() as conn, conn.cursor() as cur:
        return services.recipe_list(cur, kind, q, terms, tipo, limit, offset)


@router.get('/recipes/{rid}')
def get_recipe(rid: str, persone: float | None = Query(None, ge=1, le=200), flatten: bool = False):
    """Ricetta con ingredienti (scalati su `persone`, con `flatten` le preparazioni base sono espanse)."""
    with db.connection() as conn, conn.cursor() as cur:
        return services.recipe_get(cur, rid, persone, flatten)


@router.post('/recipes')
def create_recipe(body: RecipeIn, request: Request):
    with db.connection() as conn, conn.cursor() as cur:
        out = services.recipe_save(cur, None, body, public_base(request))
    services.invalidate_recipe_cache()
    return out


@router.put('/recipes/{rid}')
def update_recipe(rid: str, body: RecipeIn, request: Request):
    with db.connection() as conn, conn.cursor() as cur:
        out = services.recipe_save(cur, rid, body, public_base(request))
    services.invalidate_recipe_cache()
    return out


@router.delete('/recipes/{rid}', status_code=204)
def delete_recipe(rid: str):
    with db.connection() as conn, conn.cursor() as cur:
        services.recipe_delete(cur, rid)
    services.invalidate_recipe_cache()
    return Response(status_code=204)
