"""Registrazione, login e verifica dei token di accesso."""
import os
import re
import time
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request
from psycopg import errors
from pydantic import BaseModel

import db
from security import DUMMY_HASH, hash_password, verify_password

JWT_SECRET = os.environ.get('JWT_SECRET', '')
INVITE_CODE = os.environ.get('INVITE_CODE', '')
TOKEN_DAYS = int(os.environ.get('TOKEN_DAYS', '180'))
EMAIL_RE = re.compile(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')

router = APIRouter(prefix='/api/auth', tags=['auth'])


def make_token(user_id):
    exp = datetime.now(timezone.utc) + timedelta(days=TOKEN_DAYS)
    return jwt.encode({'sub': str(user_id), 'exp': exp}, JWT_SECRET, algorithm='HS256')


def current_user(request: Request):
    auth = request.headers.get('Authorization', '')
    if not auth.startswith('Bearer '):
        raise HTTPException(401, 'Accesso richiesto')
    try:
        return jwt.decode(auth[7:], JWT_SECRET, algorithms=['HS256'])['sub']
    except jwt.PyJWTError:
        raise HTTPException(401, 'Sessione scaduta, accedi di nuovo')


_fails = {}  # chiave (ip|email) -> [tentativi falliti, inizio finestra]
MAX_FAILS, WINDOW = 8, 15 * 60


def _throttled(key):
    f = _fails.get(key)
    if f and time.time() - f[1] > WINDOW:
        _fails.pop(key, None)
        return False
    return bool(f and f[0] >= MAX_FAILS)


def _fail(key):
    f = _fails.setdefault(key, [0, time.time()])
    f[0] += 1


class Credentials(BaseModel):
    email: str
    password: str
    inviteCode: str = ''


def _norm_email(email):
    email = email.strip().lower()
    if len(email) > 254 or not EMAIL_RE.match(email):
        raise HTTPException(400, 'Email non valida')
    return email


@router.post('/register')
def register(body: Credentials):
    email = _norm_email(body.email)
    if len(body.password) < 8:
        raise HTTPException(400, 'La password deve avere almeno 8 caratteri')
    if len(body.password) > 200:
        raise HTTPException(400, 'Password troppo lunga')
    with db.connection() as conn:
        first = conn.execute('select not exists (select 1 from users) as first').fetchone()['first']
        if not first and not (INVITE_CODE and body.inviteCode.strip() == INVITE_CODE):
            raise HTTPException(403, 'Codice di invito non valido')
        try:
            row = conn.execute(
                'insert into users (email, password_hash) values (%s, %s) returning id',
                (email, hash_password(body.password))).fetchone()
        except errors.UniqueViolation:
            raise HTTPException(409, 'Email già registrata')
    return {'token': make_token(row['id']), 'email': email}


@router.post('/login')
def login(body: Credentials, request: Request):
    email = body.email.strip().lower()
    key = f'{request.client.host if request.client else "?"}|{email}'
    if _throttled(key):
        raise HTTPException(429, 'Troppi tentativi, riprova tra qualche minuto')
    with db.connection() as conn:
        user = conn.execute('select id, password_hash from users where email = %s', (email,)).fetchone()
    ok = verify_password(body.password, user['password_hash'] if user else DUMMY_HASH)
    if not user or not ok:
        _fail(key)
        raise HTTPException(401, 'Email o password errati')
    _fails.pop(key, None)
    return {'token': make_token(user['id']), 'email': email}


@router.get('/me')
def me(user_id: str = Depends(current_user)):
    """Verifica la sessione e la rinnova (scadenza scorrevole)."""
    with db.connection() as conn:
        user = conn.execute('select id, email from users where id = %s', (user_id,)).fetchone()
    if not user:
        raise HTTPException(401, 'Utente non trovato')
    return {'token': make_token(user['id']), 'email': user['email']}
