from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, Field

import db
import services
from auth import current_user

router = APIRouter(prefix='/api/planner', tags=['planner'], dependencies=[Depends(current_user)])


class MealIngredient(BaseModel):
    nome: str
    quantita: float | str | None = None
    unita: str = 'num.'
    nota: str = ''


class MealIn(BaseModel):
    data: str  # YYYY-MM-DD
    pasto: str  # colazione | pranzo | cena | snack
    ricettaId: str
    persone: float = Field(2, ge=1, le=200)
    # ingredienti (già scalati) da aggiungere alla spesa; se omesso si usano tutti quelli della ricetta
    ingredienti: list[MealIngredient] | None = None


class MealUpdate(BaseModel):
    ricettaId: str
    persone: float = Field(2, ge=1, le=200)


class Skip(BaseModel):
    skipped: bool


@router.get('')
def list_planner(start: str | None = Query(None, alias='from'), end: str | None = Query(None, alias='to')):
    """Pasti e giorni saltati (pasto = "saltato") del periodo."""
    with db.connection() as conn, conn.cursor() as cur:
        return services.planner_list(cur, start, end)


@router.post('/meals')
def add_meal(body: MealIn):
    ing = None if body.ingredienti is None else [i.model_dump() for i in body.ingredienti]
    with db.connection() as conn, conn.cursor() as cur:
        return services.meal_add(cur, body.data, body.pasto, body.ricettaId, body.persone, ing)


@router.put('/meals/{meal_id}')
def update_meal(meal_id: str, body: MealUpdate):
    with db.connection() as conn, conn.cursor() as cur:
        return services.meal_update(cur, meal_id, body.ricettaId, body.persone)


@router.delete('/meals/{meal_id}', status_code=204)
def remove_meal(meal_id: str):
    with db.connection() as conn, conn.cursor() as cur:
        services.meal_remove(cur, meal_id)
    return Response(status_code=204)


@router.put('/days/{iso}/skipped', status_code=204)
def set_skipped(iso: str, body: Skip):
    with db.connection() as conn, conn.cursor() as cur:
        services.day_set_skipped(cur, iso, body.skipped)
    return Response(status_code=204)
