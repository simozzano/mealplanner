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
    theme: str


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
    if body.theme not in ('light', 'dark'):
        raise HTTPException(400, 'Tema non valido')
    with db.connection() as conn, conn.cursor() as cur:
        return repo.op_update(cur, 'appSettings', pid, {'theme': body.theme})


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
