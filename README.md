# Meal Planner

PWA personale (Vite + Preact) per ricette, lista della spesa e planner dei pasti.
Frontend su GitHub Pages, backend FastAPI su Render, dati su PostgreSQL (Neon). Accesso con email e password; la sessione resta salvata sul dispositivo.

La logica di dominio (unione delle voci della spesa, contributi dei pasti, scaling delle quantità, preparazioni base, ricerca per ingredienti) vive **nel backend**: web e futuri client nativi sono client sottili della stessa API.

## Frontend

```bash
npm install
npm run dev        # sviluppo (usa il backend su http://localhost:8000, vedi .env.development)
npm run build      # build in dist/
npm test
```

L'URL del backend di produzione si imposta in `API_URL` in `src/config.js` (oppure con la variabile `VITE_API_URL` in fase di build).

`src/api/httpSource.js` è il client dell'API; `src/lib/` contiene solo helper di interfaccia (formattazione, date, parser del testo incollato, ridimensionamento foto).

## Backend (`server/`)

- `main.py` bootstrap (CORS, errori `{error}`), `auth.py` registrazione/login/token
- `routes/` endpoint: ricette, planner, spesa, impostazioni/utenti/foto
- `services.py` azioni di dominio in transazione (la spesa è serializzata con un lock)
- `domain/` logica pura senza I/O (unità, spesa, ricette), testata in `test_domain.py`
- `db_schema.py` tabelle (si creano e aggiornano da sole all'avvio) e conversione dei valori
- `import_xlsx.py` importa `mock/mock.xlsx` (export del vecchio Google Sheet) in Postgres
- Variabili d'ambiente: vedi `server/.env.example`; con `ENABLE_DOCS=1` si espongono `/docs` e `/openapi.json`

API (tutte con `Authorization: Bearer`, errori `{ "error": "..." }`):

| Area | Endpoint |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` (rinnova il token) |
| Ricette | `GET /api/recipes?kind=&q=&ingredienti=&tipo=`, `GET /api/recipes/{id}?persone=&flatten=`, `POST /api/recipes`, `PUT/DELETE /api/recipes/{id}` |
| Planner | `GET /api/planner?from=&to=`, `POST /api/planner/meals`, `PUT/DELETE /api/planner/meals/{id}`, `PUT /api/planner/days/{iso}/skipped` |
| Spesa | `GET /api/shopping?groupBy=&supermercato=`, `POST /api/shopping/items`, `PATCH/GET/DELETE /api/shopping/items/{id}`, `POST /api/shopping/clear-bought`, `GET /api/shopping/suggest?q=` |
| Altro | `GET /api/settings`, `GET /api/people`, `PATCH /api/people/{id}`, `POST /api/photos`, `GET /api/photos/{id}` (pubblica) |

Sviluppo locale:

```bash
cd server
python -m venv .venv && .venv\Scripts\activate
pip install -r requirements.txt
# copia .env.example in server/.env.development e compilalo (database di test): viene caricato da solo.
# APP_ENV=production carica .env.production; le variabili già impostate nella shell hanno la precedenza.
uvicorn main:app --reload --port 8000
python -m unittest discover -s .          # test senza database
```

Test end-to-end delle API: `test_api.py` gira su un Postgres di prova e **svuota le tabelle**, quindi usa un database dedicato (es. un branch Neon):

```bash
pip install httpx
set TEST_DATABASE_URL=postgresql://...     # PowerShell: $env:TEST_DATABASE_URL="..."
python -m unittest test_api -v
```

Registrazione: il primo utente si crea liberamente, gli altri servono del codice `INVITE_CODE`. Tutti gli utenti condividono gli stessi dati (ricette, spesa, planner).

## Deploy

- Frontend: `.github/workflows/deploy.yml` pubblica su GitHub Pages ad ogni push su `main`.
- Backend: `render.yaml` (Render, piano free) con database Neon.
