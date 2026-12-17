# Notara

Notara is a minimalist campus notice board and day-of event reminder interface for a Class Representative. The React frontend fetches notices from the FastAPI backend; event-day reminders remain in browser localStorage.

## Project structure

- `frontend/` — React 18, TypeScript, Tailwind CSS, Vite, and PWA configuration.
  - `src/data/` — notice types, API-backed repository, and local reminder storage.
  - `src/api/` — typed client for the FastAPI endpoints.
  - `src/hooks/` — React hook for API notices and reminder state.
  - `src/lib/` — timezone-aware date helpers, client-side ICS generation, and URL query state.
- `backend/` — FastAPI and SQLModel API backed by SQLite.
  - `app/` — models, database setup, seed/reset CLI, ICS export, and notice routes.
  - `tests/` — API, seed, and ICS tests.
- `docs/Notara-Project-Report.html` — project status and architecture report.

## Frontend

The frontend loads the backend's 12 seeded notices on startup. It does not use external APIs or local seed data for application state. It fetches the complete notice list once, then applies category filtering and search client-side. Reminder selections are stored locally under `notara.reminders.v1`.

- **Feed:** Today spotlight, category filters and search, pinned-first notice list, date countdowns, and an accessible detail drawer.
- **Notice details:** event time and location, reminder toggle, share-text copying, and client-side `.ics` calendar download.
- **Calendar:** monthly view with notice markers and a selected-day agenda.
- **CR Desk:** add notices, pin or unpin, mark verified, and delete with an API-backed undo action.
- **API failure and offline behavior:** show an error with Retry, display Offline status, and disable write actions while offline or when the API is unavailable. Notice changes use optimistic updates with rollback on failure.
- **PWA:** app-shell caching supports loading the interface offline after its first load; notices still require the backend.

## Design notes

The interface uses a warm canvas (`#FAF9F7`), white surfaces (`#FFFFFF`), dark text (`#1C1C1C`), muted text (`#6B7280`), and fine dividers (`#E6E5E0`). Orange (`#D95D39`) highlights Today, urgent items, and pinned notices; teal (`#0F766E`) marks verified notices and enabled reminders. Inter/system sans-serif typography, tabular date and time numerals, responsive single-column layouts, restrained borders, and visible keyboard focus keep the UI minimal and accessible.

## Backend API

The backend is a FastAPI + SQLModel + SQLite module. On first startup it creates its tables and seeds 12 notices when the database is empty. The frontend connects to its `/api` endpoints using `VITE_API_BASE` (default `http://localhost:8000`). The backend provides:

- `GET /api/health`
- `GET /api/notices` with optional category and title/summary search filters
- `GET /api/notices/{id}`
- `POST /api/notices`
- `PATCH /api/notices/{id}` for pin and status updates
- `DELETE /api/notices/{id}`
- `GET /api/notices/{id}/ics` for calendar downloads

The default database is `backend/notara.db`. `ALLOWED_ORIGINS` and `DATABASE_URL` can be configured through `backend/.env`; see `backend/.env.example`.

## Run locally on Windows

### Frontend

In PowerShell:

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Open the local URL printed by Vite. Start the backend separately for notice data and CR Desk changes. Set `VITE_API_BASE` in `frontend/.env` if the API is hosted at a different address.

### Backend

In a separate PowerShell terminal:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
python -m uvicorn app.main:app --reload
```

The API is available at `http://localhost:8000`; interactive documentation is at `http://localhost:8000/docs`. To drop and reseed the database, run `python -m app.seed --reset` from `backend/`.

## Tests and checks

Frontend (21 tests):

```powershell
cd frontend
npm run typecheck
npm run test -- --run
npm run build
```

Backend (12 tests):

```powershell
cd backend
python -m ruff check .
python -m mypy app
python -m pytest -q
```
