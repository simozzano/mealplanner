"""Meal Planner - API (FastAPI + PostgreSQL).

Variabili d'ambiente:
  DATABASE_URL   stringa di connessione Postgres (obbligatoria)
  JWT_SECRET     segreto per firmare i token di accesso (obbligatoria, almeno 32 caratteri)
  INVITE_CODE    codice richiesto per registrare nuovi utenti (il primo utente non ne ha bisogno)
  CORS_ORIGINS   origini del frontend web, separate da virgola (es. https://utente.github.io)
  PUBLIC_URL     URL pubblico di questo servizio, usato negli URL delle foto
  TOKEN_DAYS     durata della sessione in giorni (default 180)
  ENABLE_DOCS    1 = espone /docs e /openapi.json (per generare i client)
  APP_ENV        ambiente (default development): in locale carica server/.env.<APP_ENV>; le variabili
                 già impostate (es. su Render) hanno la precedenza
"""
import os
import envfile  # noqa: F401  (carica .env.<APP_ENV>: va prima di auth/db)
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import auth
import db
from routes import misc, planner, recipes, shopping

DATABASE_URL = os.environ.get('DATABASE_URL', '')
CORS_ORIGINS = [o.strip() for o in os.environ.get(
    'CORS_ORIGINS', 'http://localhost:5173,http://localhost:4173').split(',') if o.strip()]
DOCS = os.environ.get('ENABLE_DOCS') == '1'


@asynccontextmanager
async def lifespan(_app):
    if not DATABASE_URL or len(auth.JWT_SECRET) < 32:
        raise RuntimeError('Configura DATABASE_URL e JWT_SECRET (almeno 32 caratteri)')
    db.open_pool(DATABASE_URL)
    yield
    db.close_pool()


app = FastAPI(
    title='Meal Planner API', lifespan=lifespan,
    docs_url='/docs' if DOCS else None, redoc_url=None, openapi_url='/openapi.json' if DOCS else None,
)
app.add_middleware(
    CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=['*'],
    allow_headers=['Authorization', 'Content-Type'], max_age=86400,
)
for r in (auth.router, recipes.router, planner.router, shopping.router, misc.router, misc.protected):
    app.include_router(r)


@app.exception_handler(HTTPException)
async def http_error(_req, exc):
    return JSONResponse({'error': exc.detail}, status_code=exc.status_code, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def validation_error(_req, _exc):
    return JSONResponse({'error': 'Richiesta non valida'}, status_code=422)


@app.api_route('/health', methods=['GET', 'HEAD'], include_in_schema=False)
def health():
    """Non tocca il database (così il ping periodico non tiene sveglio Postgres)."""
    return {'ok': True}
