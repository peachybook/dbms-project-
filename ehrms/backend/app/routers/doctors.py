from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.deps import get_conn, get_current_user, require_roles
from app.scheduling import all_slots
from app.schemas import DoctorCreate
from app.security import hash_password

router = APIRouter(prefix="/doctors", tags=["Doctors"])

DOCTOR_SELECT = """
    SELECT d.doctor_id, d.full_name, d.license_no, d.phone, d.consultation_fee, d.years_experience,
           dep.department_id, dep.name AS department
    FROM doctors d JOIN departments dep ON dep.department_id = d.department_id
"""


@router.get("/departments")
def list_departments(user: dict = Depends(get_current_user), conn=Depends(get_conn)):
    rows = conn.execute(text("SELECT department_id, name FROM departments ORDER BY name")).mappings().all()
    return [dict(r) for r in rows]


@router.get("")
def list_doctors(
    search: str | None = None,
    department_id: int | None = None,
    user: dict = Depends(get_current_user),
    conn=Depends(get_conn),
):
    where, params = ["TRUE"], {}
    if search:
        where.append("d.full_name ILIKE :q")
        params["q"] = f"%{search}%"
    if department_id:
        where.append("d.department_id = :dep")
        params["dep"] = department_id
    rows = conn.execute(
        text(f"{DOCTOR_SELECT} WHERE {' AND '.join(where)} ORDER BY d.full_name"), params
    ).mappings().all()
    return [dict(r) for r in rows]


@router.get("/{doctor_id}")
def get_doctor(doctor_id: int, user: dict = Depends(get_current_user), conn=Depends(get_conn)):
    row = conn.execute(text(f"{DOCTOR_SELECT} WHERE d.doctor_id = :id"), {"id": doctor_id}).mappings().first()
    if row is None:
        raise HTTPException(404, "Doctor not found")
    return dict(row)


@router.get("/{doctor_id}/slots")
def available_slots(
    doctor_id: int,
    on: date = Query(..., alias="date", description="YYYY-MM-DD"),
    user: dict = Depends(get_current_user),
    conn=Depends(get_conn),
):
    if conn.execute(text("SELECT 1 FROM doctors WHERE doctor_id = :id"), {"id": doctor_id}).first() is None:
        raise HTTPException(404, "Doctor not found")
    booked = {
        r[0]
        for r in conn.execute(
            text(
                """SELECT start_time FROM appointments
                   WHERE doctor_id = :d AND appointment_date = :dt AND status IN ('Scheduled','Completed')"""
            ),
            {"d": doctor_id, "dt": on},
        )
    }
    now = datetime.now().time()
    slots = [
        s for s in all_slots()
        if s not in booked and on >= date.today() and not (on == date.today() and s <= now)
    ]
    return {"doctor_id": doctor_id, "date": on, "available": [s.strftime("%H:%M") for s in slots]}


@router.post("", status_code=201)
def create_doctor(
    data: DoctorCreate,
    user: dict = Depends(require_roles("Admin")),
    conn=Depends(get_conn),
):
    """TRANSACTION: login account + doctor profile are created together or not at all."""
    try:
        user_id = conn.execute(
            text(
                """INSERT INTO users (email, password_hash, role_id)
                   SELECT :email, :pw, role_id FROM roles WHERE name = 'Doctor'
                   RETURNING user_id"""
            ),
            {"email": data.email.lower(), "pw": hash_password(data.password)},
        ).scalar_one()
        doctor_id = conn.execute(
            text(
                """INSERT INTO doctors (user_id, department_id, full_name, license_no, phone,
                                        consultation_fee, years_experience)
                   VALUES (:user_id, :department_id, :full_name, :license_no, :phone,
                           :consultation_fee, :years_experience)
                   RETURNING doctor_id"""
            ),
            {**data.model_dump(exclude={"email", "password"}), "user_id": user_id},
        ).scalar_one()
        conn.commit()
    except IntegrityError as e:
        conn.rollback()
        msg = str(e.orig)
        if "department_id" in msg:
            raise HTTPException(400, "Invalid department_id")
        raise HTTPException(409, "Email or license number already exists")
    return {"doctor_id": doctor_id}
