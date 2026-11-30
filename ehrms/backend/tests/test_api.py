,"""Integration tests. Need: schema loaded + seed run + DATABASE_URL set.  Run: pytest -q
(Not yet executed by the author of this file - run them and fix any failures.)"""
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def token(email, pw="Password@123"):
    r = client.post("/api/auth/login", data={"username": email, "password": pw})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_health():
    assert client.get("/api/health").json()["database"] == "connected"


def test_wrong_password_rejected():
    r = client.post("/api/auth/login", data={"username": "admin@ehrms.demo", "password": "nope"})
    assert r.status_code == 401


def test_no_token_rejected():
    assert client.get("/api/patients").status_code == 401


def test_patient_cannot_list_patients():
    assert client.get("/api/patients", headers=token("patient1@ehrms.demo")).status_code == 403


def test_receptionist_cannot_read_clinical_data():
    assert client.get("/api/consultations", headers=token("reception@ehrms.demo")).status_code == 403


def test_receptionist_cannot_create_doctor():
    r = client.post("/api/doctors", headers=token("reception@ehrms.demo"), json={})
    assert r.status_code == 403


def test_double_booking_returns_409():
    h = token("reception@ehrms.demo")
    day = (date.today() + timedelta(days=30)).isoformat()
    body = {"patient_id": 1, "doctor_id": 1, "appointment_date": day, "start_time": "11:00"}
    first = client.post("/api/appointments", headers=h, json=body)
    assert first.status_code in (201, 409)  # 409 if a previous run already booked it
    assert client.post("/api/appointments", headers=h, json=body).status_code == 409
