from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.deps import get_conn, get_current_user, get_profile_id, require_roles
from app.schemas import PatientCreate, PatientUpdate
from app.security import hash_password

router = APIRouter(prefix="/patients", tags=["Patients"])

PATIENT_DETAIL_SQL = """
    SELECT p.*, EXTRACT(YEAR FROM age(p.date_of_birth))::int AS age, u.email
    FROM patients p LEFT JOIN users u ON u.user_id = p.user_id
    WHERE p.patient_id = :pid
"""


@router.post("", status_code=201)
def create_patient(
    data: PatientCreate,
    user: dict = Depends(require_roles("Admin", "Receptionist")),
    conn=Depends(get_conn),
):
    """TRANSACTION: user login (optional) + patient row are created together or not at all."""
    try:
        user_id = None
        if data.email:
            user_id = conn.execute(
                text(
                    """INSERT INTO users (email, password_hash, role_id)
                       SELECT :email, :pw, role_id FROM roles WHERE name = 'Patient'
                       RETURNING user_id"""
                ),
                {"email": data.email.lower(), "pw": hash_password(data.password)},
            ).scalar_one()

        row = conn.execute(
            text(
                """INSERT INTO patients (user_id, full_name, date_of_birth, gender, blood_group, phone,
                                         address, emergency_contact_name, emergency_contact_phone, allergies)
                   VALUES (:user_id, :full_name, :date_of_birth, :gender, :blood_group, :phone,
                           :address, :emergency_contact_name, :emergency_contact_phone, :allergies)
                   RETURNING patient_id, mrn"""
            ),
            {**data.model_dump(exclude={"email", "password"}), "user_id": user_id},
        ).mappings().one()
        conn.commit()
    except IntegrityError:
        conn.rollback()
        raise HTTPException(409, "A user with this email already exists")
    return dict(row)


@router.get("")
def list_patients(
    search: str | None = Query(None, description="name, MRN or phone"),
    gender: str | None = None,
    blood_group: str | None = None,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: dict = Depends(require_roles("Admin", "Doctor", "Receptionist")),
    conn=Depends(get_conn),
):
    # Only fixed SQL fragments are concatenated; every VALUE is a bound parameter (no SQL injection).
    where, params = ["TRUE"], {}
    if search:
        where.append("(p.full_name ILIKE :q OR p.mrn ILIKE :q OR p.phone LIKE :q)")
        params["q"] = f"%{search}%"
    if gender:
        where.append("p.gender = :gender")
        params["gender"] = gender
    if blood_group:
        where.append("p.blood_group = :bg")
        params["bg"] = blood_group
    where_sql = " AND ".join(where)

    total = conn.execute(text(f"SELECT count(*) FROM patients p WHERE {where_sql}"), params).scalar_one()
    rows = conn.execute(
        text(
            f"""SELECT p.patient_id, p.mrn, p.full_name, p.date_of_birth,
                       EXTRACT(YEAR FROM age(p.date_of_birth))::int AS age,
                       p.gender, p.blood_group, p.phone, p.created_at
                FROM patients p WHERE {where_sql}
                ORDER BY p.created_at DESC, p.patient_id DESC
                LIMIT :limit OFFSET :offset"""
        ),
        {**params, "limit": limit, "offset": offset},
    ).mappings().all()
    return {"total": total, "items": [dict(r) for r in rows]}


# NOTE: /me must be declared BEFORE /{patient_id}, otherwise "me" is parsed as an id.
@router.get("/me")
def my_profile(user: dict = Depends(require_roles("Patient")), conn=Depends(get_conn)):
    pid = get_profile_id(conn, "Patient", user["user_id"])
    if pid is None:
        raise HTTPException(404, "No patient profile linked to this account")
    return dict(conn.execute(text(PATIENT_DETAIL_SQL), {"pid": pid}).mappings().one())


@router.get("/{patient_id}")
def get_patient(patient_id: int, user: dict = Depends(get_current_user), conn=Depends(get_conn)):
    if user["role"] == "Patient":
        if get_profile_id(conn, "Patient", user["user_id"]) != patient_id:
            raise HTTPException(403, "You can only view your own record")
    row = conn.execute(text(PATIENT_DETAIL_SQL), {"pid": patient_id}).mappings().first()
    if row is None:
        raise HTTPException(404, "Patient not found")
    return dict(row)


@router.patch("/{patient_id}")
def update_patient(
    patient_id: int,
    data: PatientUpdate,
    user: dict = Depends(require_roles("Admin", "Receptionist")),
    conn=Depends(get_conn),
):
    changes = data.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(400, "No fields to update")
    # column names come from the Pydantic model (not from the client), values are bound
    set_clause = ", ".join(f"{col} = :{col}" for col in changes)
    updated = conn.execute(
        text(f"UPDATE patients SET {set_clause} WHERE patient_id = :pid RETURNING patient_id"),
        {**changes, "pid": patient_id},
    ).first()
    if updated is None:
        raise HTTPException(404, "Patient not found")
    conn.commit()
    return {"patient_id": patient_id, "updated_fields": list(changes)}
