from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.deps import get_conn, get_current_user, get_profile_id, require_roles
from app.scheduling import all_slots, slot_end
from app.schemas import AppointmentCreate, StatusUpdate

router = APIRouter(prefix="/appointments", tags=["Appointments"])

Status = Literal["Scheduled", "Completed", "Cancelled", "No-Show"]


@router.post("", status_code=201)
def create_appointment(
    data: AppointmentCreate,
    user: dict = Depends(require_roles("Admin", "Receptionist", "Patient")),
    conn=Depends(get_conn),
):
    if user["role"] == "Patient":
        patient_id = get_profile_id(conn, "Patient", user["user_id"])
        if patient_id is None:
            raise HTTPException(403, "No patient profile linked to this account")
    else:
        if data.patient_id is None:
            raise HTTPException(422, "patient_id is required")
        patient_id = data.patient_id

    if data.start_time not in all_slots():
        raise HTTPException(422, "start_time must be a valid slot (09:00-16:30, every 30 minutes)")
    now = datetime.now()
    if data.appointment_date < now.date() or (
        data.appointment_date == now.date() and data.start_time <= now.time()
    ):
        raise HTTPException(422, "Appointment must be in the future")

    try:
        row = conn.execute(
            text(
                """INSERT INTO appointments (patient_id, doctor_id, appointment_date, start_time, end_time,
                                             reason, created_by)
                   VALUES (:p, :d, :dt, :st, :et, :reason, :by)
                   RETURNING appointment_id"""
            ),
            {
                "p": patient_id, "d": data.doctor_id, "dt": data.appointment_date,
                "st": data.start_time, "et": slot_end(data.start_time),
                "reason": data.reason, "by": user["user_id"],
            },
        ).mappings().one()
        conn.commit()
    except IntegrityError as e:
        conn.rollback()
        if "uq_doctor_slot" in str(e.orig):
            raise HTTPException(409, "This slot has just been booked. Please choose another time")
        raise HTTPException(400, "Invalid patient_id or doctor_id")
    return {"appointment_id": row["appointment_id"], "status": "Scheduled"}


@router.get("")
def list_appointments(
    status: Status | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    doctor_id: int | None = None,
    patient_id: int | None = None,
    search: str | None = Query(None, description="patient name / MRN"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: dict = Depends(get_current_user),
    conn=Depends(get_conn),
):
    where, params = ["TRUE"], {}

    # Row-level security: patients see only their own, doctors only their own schedule.
    if user["role"] in ("Patient", "Doctor"):
        profile_id = get_profile_id(conn, user["role"], user["user_id"])
        if profile_id is None:
            return {"total": 0, "items": []}
        where.append("patient_id = :scope" if user["role"] == "Patient" else "doctor_id = :scope")
        params["scope"] = profile_id

    if status:
        where.append("status = :status"); params["status"] = status
    if date_from:
        where.append("appointment_date >= :df"); params["df"] = date_from
    if date_to:
        where.append("appointment_date <= :dt"); params["dt"] = date_to
    if doctor_id:
        where.append("doctor_id = :doc"); params["doc"] = doctor_id
    if patient_id:
        where.append("patient_id = :pat"); params["pat"] = patient_id
    if search:
        where.append("(patient_name ILIKE :q OR mrn ILIKE :q)"); params["q"] = f"%{search}%"
    where_sql = " AND ".join(where)

    total = conn.execute(text(f"SELECT count(*) FROM v_appointment_details WHERE {where_sql}"), params).scalar_one()
    rows = conn.execute(
        text(
            f"""SELECT * FROM v_appointment_details WHERE {where_sql}
                ORDER BY appointment_date DESC, start_time DESC
                LIMIT :limit OFFSET :offset"""
        ),
        {**params, "limit": limit, "offset": offset},
    ).mappings().all()
    return {"total": total, "items": [dict(r) for r in rows]}


@router.patch("/{appointment_id}/status")
def update_status(
    appointment_id: int,
    body: StatusUpdate,
    user: dict = Depends(get_current_user),
    conn=Depends(get_conn),
):
    # FOR UPDATE locks the row so two people cannot change the same appointment at the same moment.
    appt = conn.execute(
        text("SELECT status, patient_id, doctor_id FROM appointments WHERE appointment_id = :id FOR UPDATE"),
        {"id": appointment_id},
    ).mappings().first()
    if appt is None:
        raise HTTPException(404, "Appointment not found")
    if appt["status"] != "Scheduled":
        raise HTTPException(409, f"Appointment is already {appt['status']}")

    role = user["role"]
    if role == "Patient":
        if get_profile_id(conn, role, user["user_id"]) != appt["patient_id"] or body.status != "Cancelled":
            raise HTTPException(403, "Patients can only cancel their own appointments")
    elif role == "Doctor":
        if get_profile_id(conn, role, user["user_id"]) != appt["doctor_id"]:
            raise HTTPException(403, "This is not your appointment")
    elif role == "Receptionist":
        if body.status == "Completed":
            raise HTTPException(403, "Only doctors can mark an appointment as completed")
    # Admin: allowed to set any status

    conn.execute(
        text("UPDATE appointments SET status = :s WHERE appointment_id = :id"),
        {"s": body.status, "id": appointment_id},
    )
    conn.commit()
    return {"appointment_id": appointment_id, "status": body.status}


@router.get("/{appointment_id}")
def get_appointment(appointment_id: int, user: dict = Depends(get_current_user), conn=Depends(get_conn)):
    row = conn.execute(
        text("SELECT * FROM v_appointment_details WHERE appointment_id = :id"), {"id": appointment_id}
    ).mappings().first()
    if row is None:
        raise HTTPException(404, "Appointment not found")
    if user["role"] in ("Patient", "Doctor"):
        key = "patient_id" if user["role"] == "Patient" else "doctor_id"
        if get_profile_id(conn, user["role"], user["user_id"]) != row[key]:
            raise HTTPException(403, "Not your appointment")
    return dict(row)
