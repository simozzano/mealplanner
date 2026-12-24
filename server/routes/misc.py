"""Impostazioni, utenti dell'app (Simone/Laura) e foto."""
import re

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel

import db
import repo
import services
from auth import current_user
from routes.recipes import public_base

router = APIRouter(prefix='/api', tags=['impostazioni'])
protected = APIRouter(prefix='/api', dependencies=[Depends(current_user)])


class PersonPatch(BaseModel):
    theme: str | None = None
    giorniVisibili: int | None = None
    pastiPianificati: list[str] | None = None


class Photo(BaseModel):
    dataUrl: str


@protected.get('/settings')
def settings():
    """Categorie, ingredienti noti, supermercati e tipi di pasto."""
    with db.connection() as conn, conn.cursor() as cur:
        return services.load_settings(cur)


@protected.get('/people')
def people():
    with db.connection() as conn, conn.cursor() as cur:
        return repo.op_list(cur, 'appSettings')


@protected.patch('/people/{pid}')
def patch_person(pid: str, body: PersonPatch):
    patch = {}
    if body.theme is not None:
        if body.theme not in ('light', 'dark'):
            raise HTTPException(400, 'Tema non valido')
        patch['theme'] = body.theme
    if body.giorniVisibili is not None:
        if body.giorniVisibili not in (7, 15, 31):
            raise HTTPException(400, 'Giorni visibili non validi (7, 15 o 31)')
        patch['giorniVisibili'] = body.giorniVisibili
    if body.pastiPianificati is not None:
        pasti = [p for p in dict.fromkeys(body.pastiPianificati) if p]
        if not pasti or any(p not in services.MEALS for p in pasti):
            raise HTTPException(400, 'Scegli almeno un pasto valido: ' + ', '.join(services.MEALS))
        patch['pastiPianificati'] = ','.join(pasti)
    if not patch:
        raise HTTPException(400, 'Nessuna impostazione da salvare')
    with db.connection() as conn, conn.cursor() as cur:
        return repo.op_update(cur, 'appSettings', pid, patch)


@protected.post('/photos')
def upload_photo(body: Photo, request: Request):
    with db.connection() as conn, conn.cursor() as cur:
        return {'url': services.store_photo(cur, body.dataUrl, public_base(request))}


@router.get('/photos/{pid}')
def get_photo(pid: str):
    # Pubblica: gli <img> non possono inviare l'header Authorization; l'URL è un UUID non indovinabile.
    if not re.fullmatch(r'[0-9a-fA-F-]{36}', pid):
        raise HTTPException(404, 'Foto non trovata')
    with db.connection() as conn:
        row = conn.execute('select mime, data from photos where id = %s', (pid,)).fetchone()
    if not row:
        raise HTTPException(404, 'Foto non trovata')
    return Response(bytes(row['data']), media_type=row['mime'],
                    headers={'Cache-Control': 'public, max-age=31536000, immutable'})
