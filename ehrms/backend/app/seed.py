"""Synthetic demo data (all names/numbers are fictional).
Run from the backend folder AFTER loading schema.sql:   python -m app.seed
Every demo account uses the password:  Password@123
"""
import random
from datetime import date, timedelta

from sqlalchemy import text

from app.database import engine
from app.scheduling import all_slots, slot_end
from app.security import hash_password

DEMO_PASSWORD = "Password@123"

DEPARTMENTS = ["Cardiology", "General Medicine", "Pediatrics", "Orthopedics", "Dermatology"]

DOCTORS = [  # name, department, fee, experience
    ("Dr. Aarav Mehta", "Cardiology", 800, 15),
    ("Dr. Priya Nair", "General Medicine", 500, 9),
    ("Dr. Rohan Kapoor", "Pediatrics", 600, 11),
    ("Dr. Sneha Iyer", "Orthopedics", 700, 13),
    ("Dr. Karan Malhotra", "Dermatology", 650, 7),
]

MEDICINES = [
    ("Paracetamol", "Tablet", "500 mg"), ("Amoxicillin", "Capsule", "500 mg"),
    ("Ibuprofen", "Tablet", "400 mg"), ("Cetirizine", "Tablet", "10 mg"),
    ("Metformin", "Tablet", "500 mg"), ("Amlodipine", "Tablet", "5 mg"),
    ("Omeprazole", "Capsule", "20 mg"), ("Azithromycin", "Tablet", "500 mg"),
    ("Cough Syrup (Dextromethorphan)", "Syrup", "100 ml"), ("Vitamin D3", "Tablet", "60000 IU"),
]

LAB_TESTS = [
    ("Hemoglobin", "g/dL", "12.0 - 17.5"), ("Fasting Blood Sugar", "mg/dL", "70 - 100"),
    ("Total Cholesterol", "mg/dL", "< 200"), ("Serum Creatinine", "mg/dL", "0.6 - 1.3"),
    ("TSH", "mIU/L", "0.4 - 4.0"), ("White Blood Cell Count", "cells/mcL", "4500 - 11000"),
    ("Vitamin D", "ng/mL", "30 - 100"), ("Platelet Count", "cells/mcL", "150000 - 450000"),
]

MALE = ["Arjun", "Vikram", "Rahul", "Amit", "Sandeep", "Manish", "Harpreet", "Gurpreet", "Nikhil", "Deepak"]
FEMALE = ["Anjali", "Pooja", "Neha", "Simran", "Kavita", "Ritu", "Manpreet", "Divya", "Meena", "Isha"]
LAST = ["Sharma", "Verma", "Singh", "Gill", "Kaur", "Bansal", "Chopra", "Joshi", "Reddy", "Bhatia"]
BLOOD = ["A+", "A-", "B+", "B-", "AB+", "O+", "O-"]
REASONS = ["Routine check-up", "Fever and cough", "Follow-up visit", "Chest discomfort",
           "Skin rash", "Joint pain", "Headache", "Child vaccination"]


def main():
    random.seed(42)
    pw_hash = hash_password(DEMO_PASSWORD)  # hashed once and reused (bcrypt is intentionally slow)

    with engine.begin() as conn:  # one transaction: all-or-nothing seeding
        roles = {name: rid for rid, name in conn.execute(text("SELECT role_id, name FROM roles"))}

        def add_user(email, role):
            return conn.execute(
                text("INSERT INTO users (email, password_hash, role_id) VALUES (:e, :p, :r) RETURNING user_id"),
                {"e": email, "p": pw_hash, "r": roles[role]},
            ).scalar_one()

        admin_id = add_user("admin@ehrms.demo", "Admin")
        reception_id = add_user("reception@ehrms.demo", "Receptionist")

        dep_ids = {}
        for name in DEPARTMENTS:
            dep_ids[name] = conn.execute(
                text("INSERT INTO departments (name) VALUES (:n) RETURNING department_id"), {"n": name}
            ).scalar_one()

        doctor_ids = []
        for i, (name, dep, fee, exp) in enumerate(DOCTORS, start=1):
            uid = add_user(f"doctor{i}@ehrms.demo", "Doctor")
            doctor_ids.append(conn.execute(
                text("""INSERT INTO doctors (user_id, department_id, full_name, license_no, phone,
                                             consultation_fee, years_experience)
                        VALUES (:u, :d, :n, :l, :ph, :f, :e) RETURNING doctor_id"""),
                {"u": uid, "d": dep_ids[dep], "n": name, "l": f"PMC-{10000 + i}",
                 "ph": f"90000{i:05d}", "f": fee, "e": exp},
            ).scalar_one())

        for name, form, strength in MEDICINES:
            conn.execute(text("INSERT INTO medicines (name, form, strength) VALUES (:n, :f, :s)"),
                         {"n": name, "f": form, "s": strength})
        for name, unit, ref in LAB_TESTS:
            conn.execute(text("INSERT INTO lab_tests (name, unit, reference_range) VALUES (:n, :u, :r)"),
                         {"n": name, "u": unit, "r": ref})

        patient_ids = []
        for i in range(1, 21):
            gender = random.choice(["Male", "Female"])
            first = random.choice(MALE if gender == "Male" else FEMALE)
            uid = add_user(f"patient{i}@ehrms.demo", "Patient") if i <= 5 else None  # first 5 get logins
            patient_ids.append(conn.execute(
                text("""INSERT INTO patients (user_id, full_name, date_of_birth, gender, blood_group, phone,
                                              address, emergency_contact_name, emergency_contact_phone, allergies)
                        VALUES (:u, :n, :dob, :g, :bg, :ph, :addr, :ecn, :ecp, :al) RETURNING patient_id"""),
                {"u": uid, "n": f"{first} {random.choice(LAST)}", "g": gender,
                 "dob": date(1960, 1, 1) + timedelta(days=random.randint(0, 20000)),
                 "bg": random.choice(BLOOD), "ph": f"98{random.randint(10000000, 99999999)}",
                 "addr": f"{random.randint(1, 200)}, Model Town, Amritsar", "ecn": f"{random.choice(FEMALE)} {random.choice(LAST)}",
                 "ecp": f"97{random.randint(10000000, 99999999)}",
                 "al": random.choice([None, None, "Penicillin", "Dust", "Peanuts"])},
            ).scalar_one())

        slots, used, today = all_slots(), set(), date.today()
        for _ in range(80):
            d = today + timedelta(days=random.randint(-10, 7))
            doc, slot = random.choice(doctor_ids), random.choice(slots)
            if d.weekday() == 6 or (doc, d, slot) in used:
                continue
            used.add((doc, d, slot))
            if d < today:
                status = random.choices(["Completed", "Cancelled", "No-Show"], [70, 20, 10])[0]
            else:
                status = random.choices(["Scheduled", "Cancelled"], [90, 10])[0]
            conn.execute(
                text("""INSERT INTO appointments (patient_id, doctor_id, appointment_date, start_time, end_time,
                                                  status, reason, created_by)
                        VALUES (:p, :d, :dt, :st, :et, :s, :r, :by)"""),
                {"p": random.choice(patient_ids), "d": doc, "dt": d, "st": slot, "et": slot_end(slot),
                 "s": status, "r": random.choice(REASONS), "by": reception_id},
            )

    print("Seed complete.")
    print("Logins (password for all: Password@123):")
    print("  admin@ehrms.demo | reception@ehrms.demo | doctor1..5@ehrms.demo | patient1..5@ehrms.demo")


if __name__ == "__main__":
    main()
