# Viva questions (with short answers)

**Normalization**
1. *Why is the schema in 3NF?* Every non-key attribute depends only on the key. Example: patient/doctor are not stored in `consultations`; they are reached via `appointment_id`. Medicine details live in `medicines`, not repeated in each prescription row.
2. *Why split prescriptions and prescription_items?* One prescription has many medicines (1:N); keeping them in one row would violate 1NF.
3. *Any intentional denormalization?* `patients.allergies` is free text for simplicity; a separate `patient_allergies` table would be the fully normalized version.
4. *Why `users` separate from `patients`/`doctors`?* Authentication data is separate from profile data; a patient may have no login (nullable unique `user_id`).

**Keys and constraints**
5. *Primary vs unique vs foreign key?* PK identifies a row (not null, unique); unique allows alternate identifiers (`license_no`, `mrn`); FK enforces referential integrity.
6. *Why `ON DELETE RESTRICT` on appointments?* Medical history must not disappear when a doctor/patient is deleted.
7. *What is a partial unique index?* `uq_doctor_slot` is unique only where status is Scheduled/Completed, so cancelled slots can be rebooked.
8. *CHECK constraints used?* gender, blood group, `end_time > start_time`, vitals ranges, `duration_days > 0`, lab result required when Completed.

**Transactions and concurrency**
9. *Where do you use transactions?* Creating a doctor (user + doctor), a patient (optional user + patient), and a consultation (consultation + appointment status + prescription + items + lab orders).
10. *Explain ACID with this example.* If the prescription insert fails, the consultation and the status change roll back (Atomicity); constraints keep data valid (Consistency); concurrent users don't see partial data (Isolation); committed data survives a crash (Durability).
11. *Two receptionists book the same slot simultaneously?* The unique index lets only one INSERT succeed; the other gets a unique violation, which the API returns as HTTP 409.
12. *What does `SELECT … FOR UPDATE` do?* Locks the selected row until commit so concurrent status changes are serialized.

**SQL**
13. *Why use a view?* `v_appointment_details` hides a 4-table join and is reused by the API.
14. *INNER vs LEFT JOIN?* See queries 1-2 in `SQL_QUERIES.sql`.
15. *Why are indexes created?* Speed up lookups on doctor/date, patient, and name search; every index costs write performance and space.
16. *How is SQL injection prevented?* All values are bound parameters; only fixed SQL fragments are concatenated.

**Security**
17. *Why bcrypt?* Slow, salted hash; resists brute force and rainbow tables.
18. *Authentication vs authorization?* Login/JWT proves identity; `require_roles` and row-level checks decide what that identity can do.
19. *Why the same error for wrong email and wrong password?* Prevents user enumeration.

# Resume text

**EHRMS - Electronic Health Record Management System** | React, TypeScript, Tailwind CSS, FastAPI, PostgreSQL
- Designed a 3NF PostgreSQL schema (12 tables) with foreign keys, CHECK constraints, partial unique indexes and a reporting view.
- Built a FastAPI REST API with JWT authentication, role-based and row-level access control for four user roles.
- Implemented atomic multi-table transactions for consultations, prescriptions and lab orders, plus race-condition-safe appointment booking.
- Developed a responsive React + TypeScript interface with live slot availability, search/filter/pagination, role-based dashboards and PDF export.
- Wrote integration tests, SQL documentation and an ER diagram; deployed with synthetic data only.

*(Edit the last bullet to match what you actually finish and test.)*
