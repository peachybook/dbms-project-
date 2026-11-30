from fastapi import APIRouter, Depends
from sqlalchemy import text

from app.deps import get_conn, get_current_user, get_profile_id

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("")
def dashboard(user: dict = Depends(get_current_user), conn=Depends(get_conn)):
    role = user["role"]
    sid = get_profile_id(conn, role, user["user_id"])
    scope, p = "", {}
    if role == "Doctor":
        scope, p = "AND a.doctor_id = :sid", {"sid": sid}
    elif role == "Patient":
        scope, p = "AND a.patient_id = :sid", {"sid": sid}

    def one(sql: str) -> int:
        return conn.execute(text(sql), p).scalar_one()

    cards = []
    if role in ("Admin", "Receptionist"):
        cards += [{"label": "Patients", "value": one("SELECT count(*) FROM patients")},
                  {"label": "Doctors", "value": one("SELECT count(*) FROM doctors")}]
    cards += [
        {"label": "Today's appointments", "value": one(
            f"SELECT count(*) FROM appointments a WHERE a.appointment_date = CURRENT_DATE AND a.status = 'Scheduled' {scope}")},
        {"label": "Upcoming appointments", "value": one(
            f"SELECT count(*) FROM appointments a WHERE a.appointment_date > CURRENT_DATE AND a.status = 'Scheduled' {scope}")},
    ]
    if role != "Receptionist":
        cards += [
            {"label": "Consultations", "value": one(
                f"""SELECT count(*) FROM consultations c JOIN appointments a ON a.appointment_id = c.appointment_id
                    WHERE TRUE {scope}""")},
            {"label": "Pending lab results", "value": one(
                f"""SELECT count(*) FROM lab_reports lr
                    JOIN consultations c ON c.consultation_id = lr.consultation_id
                    JOIN appointments a ON a.appointment_id = c.appointment_id
                    WHERE lr.status = 'Ordered' {scope}""")},
        ]

    by_status = conn.execute(
        text(f"SELECT a.status AS label, count(*) AS value FROM appointments a WHERE TRUE {scope} GROUP BY a.status ORDER BY value DESC"), p
    ).mappings().all()
    daily = conn.execute(
        text(
            f"""SELECT to_char(g::date, 'DD Mon') AS label, count(a.appointment_id) AS value
                FROM generate_series(CURRENT_DATE - 6, CURRENT_DATE, interval '1 day') g
                LEFT JOIN appointments a ON a.appointment_date = g::date AND a.status <> 'Cancelled' {scope}
                GROUP BY g ORDER BY g"""
        ), p
    ).mappings().all()
    by_department = []
    if role in ("Admin", "Receptionist"):
        by_department = conn.execute(
            text(
                """SELECT dep.name AS label, count(*) AS value
                   FROM appointments a
                   JOIN doctors d ON d.doctor_id = a.doctor_id
                   JOIN departments dep ON dep.department_id = d.department_id
                   GROUP BY dep.name ORDER BY value DESC"""
            )
        ).mappings().all()
    return {"cards": cards, "by_status": [dict(r) for r in by_status],
            "daily": [dict(r) for r in daily], "by_department": [dict(r) for r in by_department]}
