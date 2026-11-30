# EHRMS - Electronic Health Record Management System

Role-based hospital system: **React + TypeScript + Tailwind** | **FastAPI** | **PostgreSQL**.
Roles: Admin, Doctor, Patient, Receptionist. All data is synthetic.

## Features
- JWT login (bcrypt hashes), role-based access control, row-level scoping (patients/doctors see only their own data)
- Patient and doctor management with search, filters and pagination
- Appointment booking with live slot availability; double-booking blocked by a DB unique index
- Consultations (vitals, diagnosis) + prescriptions + lab orders saved in **one transaction**
- Lab result entry, consultation history, role-specific dashboards (SQL aggregates)
- PDF export of a full consultation summary (ReportLab)

## Setup
**Prerequisites:** Python 3.10+, Node 18+, PostgreSQL 13+.

```bash
# 1. Database
psql -U postgres -c "CREATE DATABASE ehrms;"
psql -U postgres -d ehrms -f database/schema.sql

# 2. Backend
cd backend
python -m venv venv && source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                   # edit DATABASE_URL and SECRET_KEY
python -m app.seed
uvicorn app.main:app --reload                          # http://localhost:8000/docs

# 3. Frontend (new terminal)
cd frontend
npm install
cp .env.example .env
npm run dev                                            # http://localhost:5173
```

Demo logins (password `Password@123`): `admin@ehrms.demo`, `reception@ehrms.demo`, `doctor1@ehrms.demo`, `patient1@ehrms.demo`.

## Tests
`cd backend && pip install -r requirements-dev.txt && pytest -q` (needs the seeded database).

## Project layout
```
database/schema.sql      tables, constraints, indexes, view
backend/app/             main.py, deps.py (auth + RBAC), routers/, pdf.py, seed.py
frontend/src/            pages/, components/, lib/ (api client, auth context)
docs/SQL_QUERIES.sql     joins, aggregates, window functions, transactions
docs/VIVA_AND_RESUME.md  viva Q&A and resume text
```

## ER diagram
```mermaid
erDiagram
  ROLES ||--o{ USERS : has
  USERS ||--o| DOCTORS : "login for"
  USERS ||--o| PATIENTS : "login for"
  DEPARTMENTS ||--o{ DOCTORS : employs
  PATIENTS ||--o{ APPOINTMENTS : books
  DOCTORS ||--o{ APPOINTMENTS : attends
  APPOINTMENTS ||--o| CONSULTATIONS : "results in"
  CONSULTATIONS ||--o{ PRESCRIPTIONS : has
  PRESCRIPTIONS ||--|{ PRESCRIPTION_ITEMS : contains
  MEDICINES ||--o{ PRESCRIPTION_ITEMS : "prescribed as"
  CONSULTATIONS ||--o{ LAB_REPORTS : orders
  LAB_TESTS ||--o{ LAB_REPORTS : "type of"
```
(GitHub renders this automatically. Export a PNG from https://mermaid.live for your report.)

## API overview
`/api/auth/login|me` · `/api/patients` · `/api/doctors` (+`/slots?date=`) · `/api/appointments` · `/api/consultations` (+`/{id}/pdf`) · `/api/lab-reports` · `/api/catalog/*` · `/api/dashboard`. Full interactive docs at `/docs`.

## Known limitations / future work
No refresh tokens or rate limiting, JWT stored in localStorage (XSS trade-off), fixed clinic hours, no audit log, no file uploads.
