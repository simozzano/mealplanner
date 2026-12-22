"""Hash delle password (scrypt, libreria standard)."""
import base64
import hashlib
import hmac
import os

_N, _R, _P = 2 ** 14, 8, 1


def _b64(b):
    return base64.b64encode(b).decode()


def hash_password(password):
    salt = os.urandom(16)
    h = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    return f'scrypt${_b64(salt)}${_b64(h)}'


def verify_password(password, stored):
    try:
        scheme, salt, expected = stored.split('$')
        if scheme != 'scrypt':
            return False
        h = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt), n=_N, r=_R, p=_P, dklen=32)
        return hmac.compare_digest(h, base64.b64decode(expected))
    except Exception:
        return False


# Hash fittizio: verificato anche quando l'email non esiste, per non rivelarlo dal tempo di risposta
DUMMY_HASH = hash_password('dummy-password')
