from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.deps import get_conn, get_current_user, get_profile_id, require_roles
from app.pdf import build_consultation_pdf
from app.schemas import ConsultationCreate, LabResultUpdate

consultations = APIRouter(prefix="/consultations", tags=["Consultations"])
lab_reports = APIRouter(prefix="/lab-reports", tags=["Lab reports"])
catalog = APIRouter(prefix="/catalog", tags=["Catalog"])


# ---------------- catalog (dropdown data) ----------------
@catalog.get("/medicines")
def medicines(user: dict = Depends(get_current_user), conn=Depends(get_conn)):
    rows = conn.execute(text("SELECT medicine_id, name, form, strength FROM medicines ORDER BY name")).mappings().all()
    return [dict(r) for r in rows]


@catalog.get("/lab-tests")
def lab_tests(user: dict = Depends(get_current_user), conn=Depends(get_conn)):
    rows = conn.execute(text("SELECT test_id, name, unit, reference_range FROM lab_tests ORDER BY name")).mappings().all()
    return [dict(r) for r in rows]


# ---------------- consultations ----------------
@consultations.post("", status_code=201)
def create_consultation(
    data: ConsultationCreate,
    user: dict = Depends(require_roles("Doctor")),
    conn=Depends(get_conn),
):
    """ONE TRANSACTION: consultation + appointment->Completed + prescription + items + lab orders."""
    doctor_id = get_profile_id(conn, "Doctor", user["user_id"])
    appt = conn.execute(
        text("SELECT status, doctor_id FROM appointments WHERE appointment_id = :id FOR UPDATE"),
        {"id": data.appointment_id},
    ).mappings().first()
    if appt is None:
        raise HTTPException(404, "Appointment not found")
    if appt["doctor_id"] != doctor_id:
        raise HTTPException(403, "This is not your appointment")
    if appt["status"] != "Scheduled":
        raise HTTPException(409, f"Appointment is already {appt['status']}")

    try:
        fields = data.model_dump(exclude={"prescription", "lab_test_ids"})
        cid = conn.execute(
            text(
                """INSERT INTO consultations (appointment_id, chief_complaint, diagnosis, notes, bp_systolic,
                          bp_diastolic, heart_rate, temperature_c, weight_kg, follow_up_date)
                   VALUES (:appointment_id, :chief_complaint, :diagnosis, :notes, :bp_systolic,
                           :bp_diastolic, :heart_rate, :temperature_c, :weight_kg, :follow_up_date)
                   RETURNING consultation_id"""
            ),
            fields,
        ).scalar_one()
        conn.execute(text("UPDATE appointments SET status = 'Completed' WHERE appointment_id = :id"),
                     {"id": data.appointment_id})

        if data.prescription:
            pid = conn.execute(
                text("INSERT INTO prescriptions (consultation_id, notes) VALUES (:c, :n) RETURNING prescription_id"),
                {"c": cid, "n": data.prescription.notes},
            ).scalar_one()
            for it in data.prescription.items:
                conn.execute(
                    text(
                        """INSERT INTO prescription_items (prescription_id, medicine_id, dosage, frequency,
                                                           duration_days, instructions)
                           VALUES (:p, :m, :dosage, :frequency, :duration_days, :instructions)"""
                    ),
                    {"p": pid, "m": it.medicine_id, **it.model_dump(exclude={"medicine_id"})},
                )
        for tid in sorted(set(data.lab_test_ids)):
            conn.execute(text("INSERT INTO lab_reports (consultation_id, test_id) VALUES (:c, :t)"),
                         {"c": cid, "t": tid})
        conn.commit()
    except IntegrityError as e:
        conn.rollback()
        if getattr(e.orig, "pgcode", None) == "23505":
            raise HTTPException(409, "Duplicate entry (same medicine listed twice, or consultation already exists)")
        raise HTTPException(400, "Invalid medicine or lab test id")
    return {"consultation_id": cid}


def _can_view(conn, user: dict, patient_id: int) -> bool:
    if user["role"] in ("Admin", "Doctor"):
        return True
    if user["role"] == "Patient":
        return get_profile_id(conn, "Patient", user["user_id"]) == patient_id
    return False  # receptionists never see clinical data


@consultations.get("")
def list_consultations(
    patient_id: int | None = None,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: dict = Depends(require_roles("Admin", "Doctor", "Patient")),
    conn=Depends(get_conn),
):
    where, params = ["TRUE"], {}
    if user["role"] == "Patient":
        patient_id = get_profile_id(conn, "Patient", user["user_id"])
        if patient_id is None:
            return {"total": 0, "items": []}
    if patient_id:
        where.append("a.patient_id = :pid")
        params["pid"] = patient_id
    base = """FROM consultations c
              JOIN appointments a ON a.appointment_id = c.appointment_id
              JOIN patients p ON p.patient_id = a.patient_id
              JOIN doctors d ON d.doctor_id = a.doctor_id
              JOIN departments dep ON dep.department_id = d.department_id
              WHERE """ + " AND ".join(where)
    total = conn.execute(text(f"SELECT count(*) {base}"), params).scalar_one()
    rows = conn.execute(
        text(
            f"""SELECT c.consultation_id, a.appointment_date, p.patient_id, p.full_name AS patient_name,
                       d.full_name AS doctor_name, dep.name AS department, c.chief_complaint,
                       c.diagnosis, c.follow_up_date {base}
                ORDER BY a.appointment_date DESC, c.consultation_id DESC LIMIT :limit OFFSET :offset"""
        ),
        {**params, "limit": limit, "offset": offset},
    ).mappings().all()
    return {"total": total, "items": [dict(r) for r in rows]}


def _detail(conn, cid: int, user: dict) -> dict:
    c = conn.execute(
        text(
            """SELECT c.*, a.appointment_date, a.patient_id, a.doctor_id,
                      p.full_name AS patient_name, p.mrn, p.date_of_birth, p.gender, p.blood_group, p.allergies,
                      d.full_name AS doctor_name, dep.name AS department
               FROM consultations c
               JOIN appointments a ON a.appointment_id = c.appointment_id
               JOIN patients p ON p.patient_id = a.patient_id
               JOIN doctors d ON d.doctor_id = a.doctor_id
               JOIN departments dep ON dep.department_id = d.department_id
               WHERE c.consultation_id = :id"""
        ),
        {"id": cid},
    ).mappings().first()
    if c is None:
        raise HTTPException(404, "Consultation not found")
    if not _can_view(conn, user, c["patient_id"]):
        raise HTTPException(403, "You do not have access to this record")
    items = conn.execute(
        text(
            """SELECT pi.item_id, m.name AS medicine, m.form, m.strength, pi.dosage, pi.frequency,
                      pi.duration_days, pi.instructions
               FROM prescriptions pr
               JOIN prescription_items pi ON pi.prescription_id = pr.prescription_id
               JOIN medicines m ON m.medicine_id = pi.medicine_id
               WHERE pr.consultation_id = :id ORDER BY pi.item_id"""
        ),
        {"id": cid},
    ).mappings().all()
    labs = conn.execute(
        text(
            """SELECT lr.report_id, t.name AS test_name, t.unit, t.reference_range, lr.status,
                      lr.result_value, lr.remarks, lr.reported_at
               FROM lab_reports lr JOIN lab_tests t ON t.test_id = lr.test_id
               WHERE lr.consultation_id = :id ORDER BY lr.report_id"""
        ),
        {"id": cid},
    ).mappings().all()
    return {"consultation": dict(c), "prescription_items": [dict(i) for i in items], "lab_reports": [dict(l) for l in labs]}


@consultations.get("/{consultation_id}")
def get_consultation(consultation_id: int, user: dict = Depends(get_current_user), conn=Depends(get_conn)):
    return _detail(conn, consultation_id, user)


@consultations.get("/{consultation_id}/pdf")
def consultation_pdf(consultation_id: int, user: dict = Depends(get_current_user), conn=Depends(get_conn)):
    d = _detail(conn, consultation_id, user)
    pdf = build_consultation_pdf(d["consultation"], d["prescription_items"], d["lab_reports"])
    return Response(pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="consultation-{consultation_id}.pdf"'})


# ---------------- lab reports ----------------
@lab_reports.get("")
def list_lab_reports(
    status: Literal["Ordered", "Completed"] | None = None,
    patient_id: int | None = None,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: dict = Depends(require_roles("Admin", "Doctor", "Patient")),
    conn=Depends(get_conn),
):
    where, params = ["TRUE"], {}
    if user["role"] in ("Patient", "Doctor"):
        sid = get_profile_id(conn, user["role"], user["user_id"])
        if sid is None:
            return {"total": 0, "items": []}
        where.append("a.patient_id = :sid" if user["role"] == "Patient" else "a.doctor_id = :sid")
        params["sid"] = sid
    if status:
        where.append("lr.status = :status"); params["status"] = status
    if patient_id:
        where.append("a.patient_id = :pid"); params["pid"] = patient_id
    base = """FROM lab_reports lr
              JOIN lab_tests t ON t.test_id = lr.test_id
              JOIN consultations c ON c.consultation_id = lr.consultation_id
              JOIN appointments a ON a.appointment_id = c.appointment_id
              JOIN patients p ON p.patient_id = a.patient_id
              JOIN doctors d ON d.doctor_id = a.doctor_id
              WHERE """ + " AND ".join(where)
    total = conn.execute(text(f"SELECT count(*) {base}"), params).scalar_one()
    rows = conn.execute(
        text(
            f"""SELECT lr.report_id, lr.status, lr.result_value, lr.remarks, lr.ordered_at, lr.reported_at,
                       t.name AS test_name, t.unit, t.reference_range, c.consultation_id,
                       p.patient_id, p.full_name AS patient_name, p.mrn, d.full_name AS doctor_name {base}
                ORDER BY (lr.status = 'Ordered') DESC, lr.ordered_at DESC LIMIT :limit OFFSET :offset"""
        ),
        {**params, "limit": limit, "offset": offset},
    ).mappings().all()
    return {"total": total, "items": [dict(r) for r in rows]}


@lab_reports.patch("/{report_id}")
def enter_result(
    report_id: int,
    body: LabResultUpdate,
    user: dict = Depends(require_roles("Admin", "Doctor")),
    conn=Depends(get_conn),
):
    row = conn.execute(
        text(
            """SELECT lr.status, a.doctor_id
               FROM lab_reports lr
               JOIN consultations c ON c.consultation_id = lr.consultation_id
               JOIN appointments a ON a.appointment_id = c.appointment_id
               WHERE lr.report_id = :id FOR UPDATE OF lr"""
        ),
        {"id": report_id},
    ).mappings().first()
    if row is None:
        raise HTTPException(404, "Lab report not found")
    if user["role"] == "Doctor" and get_profile_id(conn, "Doctor", user["user_id"]) != row["doctor_id"]:
        raise HTTPException(403, "This report belongs to another doctor's patient")
    if row["status"] == "Completed":
        raise HTTPException(409, "Result already entered")
    conn.execute(
        text(
            """UPDATE lab_reports SET status = 'Completed', result_value = :v, remarks = :r, reported_at = now()
               WHERE report_id = :id"""
        ),
        {"v": body.result_value, "r": body.remarks, "id": report_id},
    )
    conn.commit()
    return {"report_id": report_id, "status": "Completed"}
