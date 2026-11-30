from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import settings
from app.database import engine
from app.routers import appointments, auth, dashboard, doctors, patients
from app.routers.clinical import catalog, consultations, lab_reports

app = FastAPI(title="EHRMS API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth.router, patients.router, doctors.router, appointments.router,
          dashboard.router, consultations, lab_reports, catalog):
    app.include_router(r, prefix="/api")


@app.get("/api/health", tags=["System"])
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok", "database": "connected"}
