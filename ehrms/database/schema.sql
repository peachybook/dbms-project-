-- =====================================================================
-- EHRMS schema | PostgreSQL 13+ | Normalised to 3NF
-- Run:  psql -U postgres -d ehrms -f database/schema.sql
-- WARNING: drops and recreates all tables (development use only)
-- =====================================================================
DROP VIEW  IF EXISTS v_appointment_details;
DROP TABLE IF EXISTS lab_reports, prescription_items, prescriptions, consultations,
                     appointments, patients, doctors, users, roles, departments,
                     medicines, lab_tests CASCADE;
DROP SEQUENCE IF EXISTS mrn_seq;

-- ---------- Authentication ----------
CREATE TABLE roles (
    role_id  SMALLINT    PRIMARY KEY,
    name     VARCHAR(20) NOT NULL UNIQUE
);
INSERT INTO roles (role_id, name) VALUES (1,'Admin'), (2,'Doctor'), (3,'Patient'), (4,'Receptionist');

CREATE TABLE users (
    user_id       INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email         VARCHAR(255) NOT NULL,
    password_hash TEXT         NOT NULL,
    role_id       SMALLINT     NOT NULL REFERENCES roles(role_id),
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT chk_users_email CHECK (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
);
-- case-insensitive uniqueness: Test@x.com and test@x.com are the same account
CREATE UNIQUE INDEX uq_users_email_lower ON users (lower(email));

-- ---------- Master data ----------
CREATE TABLE departments (
    department_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name          VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE medicines (
    medicine_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        VARCHAR(120) NOT NULL UNIQUE,
    form        VARCHAR(30)  NOT NULL,          -- Tablet, Syrup, Injection...
    strength    VARCHAR(30)
);

CREATE TABLE lab_tests (
    test_id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name            VARCHAR(120) NOT NULL UNIQUE,
    unit            VARCHAR(30),
    reference_range VARCHAR(60)
);

-- ---------- People ----------
CREATE TABLE doctors (
    doctor_id        INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id          INT NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE RESTRICT,
    department_id    INT NOT NULL REFERENCES departments(department_id),
    full_name        VARCHAR(120) NOT NULL,
    license_no       VARCHAR(40)  NOT NULL UNIQUE,
    phone            VARCHAR(15)  NOT NULL,
    consultation_fee NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (consultation_fee >= 0),
    years_experience SMALLINT NOT NULL DEFAULT 0 CHECK (years_experience BETWEEN 0 AND 60)
);

CREATE SEQUENCE mrn_seq START 1001;

CREATE TABLE patients (
    patient_id              INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id                 INT UNIQUE REFERENCES users(user_id) ON DELETE SET NULL, -- optional portal login
    mrn                     VARCHAR(20) NOT NULL UNIQUE DEFAULT ('MRN-' || nextval('mrn_seq')),
    full_name               VARCHAR(120) NOT NULL,
    date_of_birth           DATE NOT NULL CHECK (date_of_birth > DATE '1900-01-01'),
    gender                  VARCHAR(10) NOT NULL CHECK (gender IN ('Male','Female','Other')),
    blood_group             VARCHAR(3)  CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    phone                   VARCHAR(15) NOT NULL,
    address                 TEXT,
    emergency_contact_name  VARCHAR(120),
    emergency_contact_phone VARCHAR(15),
    allergies               TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Appointments ----------
CREATE TABLE appointments (
    appointment_id   INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    patient_id       INT NOT NULL REFERENCES patients(patient_id) ON DELETE RESTRICT,
    doctor_id        INT NOT NULL REFERENCES doctors(doctor_id)   ON DELETE RESTRICT,
    appointment_date DATE NOT NULL,
    start_time       TIME NOT NULL,
    end_time         TIME NOT NULL,
    status           VARCHAR(12) NOT NULL DEFAULT 'Scheduled'
                     CHECK (status IN ('Scheduled','Completed','Cancelled','No-Show')),
    reason           TEXT,
    created_by       INT REFERENCES users(user_id) ON DELETE SET NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_appt_time CHECK (end_time > start_time)
);
-- DB-level double-booking protection (race-condition safe):
-- one active appointment per doctor per slot; cancelled slots can be re-booked.
CREATE UNIQUE INDEX uq_doctor_slot
    ON appointments (doctor_id, appointment_date, start_time)
    WHERE status IN ('Scheduled','Completed');
CREATE INDEX idx_appt_doctor_date ON appointments (doctor_id, appointment_date);
CREATE INDEX idx_appt_patient     ON appointments (patient_id);

-- ---------- Clinical records ----------
CREATE TABLE consultations (
    consultation_id  INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    appointment_id   INT NOT NULL UNIQUE REFERENCES appointments(appointment_id) ON DELETE RESTRICT,
    chief_complaint  TEXT NOT NULL,
    diagnosis        TEXT NOT NULL,
    notes            TEXT,
    bp_systolic      SMALLINT CHECK (bp_systolic  BETWEEN 40 AND 300),
    bp_diastolic     SMALLINT CHECK (bp_diastolic BETWEEN 20 AND 200),
    heart_rate       SMALLINT CHECK (heart_rate   BETWEEN 20 AND 250),
    temperature_c    NUMERIC(4,1) CHECK (temperature_c BETWEEN 30 AND 45),
    weight_kg        NUMERIC(5,1) CHECK (weight_kg > 0),
    follow_up_date   DATE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE prescriptions (
    prescription_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    consultation_id INT NOT NULL REFERENCES consultations(consultation_id) ON DELETE RESTRICT,
    issued_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    notes           TEXT
);

CREATE TABLE prescription_items (
    item_id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    prescription_id INT NOT NULL REFERENCES prescriptions(prescription_id) ON DELETE CASCADE,
    medicine_id     INT NOT NULL REFERENCES medicines(medicine_id),
    dosage          VARCHAR(40) NOT NULL,       -- e.g. '500 mg'
    frequency       VARCHAR(40) NOT NULL,       -- e.g. '1-0-1'
    duration_days   SMALLINT NOT NULL CHECK (duration_days > 0),
    instructions    TEXT,
    UNIQUE (prescription_id, medicine_id)
);

CREATE TABLE lab_reports (
    report_id       INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    consultation_id INT NOT NULL REFERENCES consultations(consultation_id) ON DELETE RESTRICT,
    test_id         INT NOT NULL REFERENCES lab_tests(test_id),
    status          VARCHAR(10) NOT NULL DEFAULT 'Ordered' CHECK (status IN ('Ordered','Completed')),
    result_value    TEXT,
    remarks         TEXT,
    ordered_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    reported_at     TIMESTAMPTZ,
    CONSTRAINT chk_lab_result CHECK (status = 'Ordered' OR (result_value IS NOT NULL AND reported_at IS NOT NULL))
);
CREATE INDEX idx_lab_consultation ON lab_reports (consultation_id);

-- ---------- Search indexes ----------
CREATE INDEX idx_patients_name  ON patients (lower(full_name));
CREATE INDEX idx_patients_phone ON patients (phone);

-- ---------- View used by the API ----------
CREATE VIEW v_appointment_details AS
SELECT a.appointment_id, a.appointment_date, a.start_time, a.end_time, a.status, a.reason,
       p.patient_id, p.full_name AS patient_name, p.mrn,
       d.doctor_id,  d.full_name AS doctor_name,  dep.name AS department
FROM appointments a
JOIN patients    p   ON p.patient_id    = a.patient_id
JOIN doctors     d   ON d.doctor_id     = a.doctor_id
JOIN departments dep ON dep.department_id = d.department_id;
