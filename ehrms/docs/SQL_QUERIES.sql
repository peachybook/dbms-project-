-- Demonstration queries for the viva (run in psql / pgAdmin after seeding)

-- 1. INNER JOIN (4 tables): appointment list with patient, doctor, department
SELECT a.appointment_date, a.start_time, p.full_name AS patient, d.full_name AS doctor, dep.name AS department, a.status
FROM appointments a
JOIN patients p ON p.patient_id = a.patient_id
JOIN doctors d ON d.doctor_id = a.doctor_id
JOIN departments dep ON dep.department_id = d.department_id
ORDER BY a.appointment_date DESC;

-- 2. LEFT JOIN: patients who have never had an appointment
SELECT p.patient_id, p.full_name
FROM patients p LEFT JOIN appointments a ON a.patient_id = p.patient_id
WHERE a.appointment_id IS NULL;

-- 3. GROUP BY + HAVING: doctors with more than 3 completed appointments
SELECT d.full_name, count(*) AS completed
FROM appointments a JOIN doctors d ON d.doctor_id = a.doctor_id
WHERE a.status = 'Completed'
GROUP BY d.full_name HAVING count(*) > 3 ORDER BY completed DESC;

-- 4. Aggregate: revenue estimate per department (completed visits x consultation fee)
SELECT dep.name, sum(d.consultation_fee) AS revenue
FROM appointments a
JOIN doctors d ON d.doctor_id = a.doctor_id
JOIN departments dep ON dep.department_id = d.department_id
WHERE a.status = 'Completed' GROUP BY dep.name ORDER BY revenue DESC;

-- 5. Subquery: patients with at least one pending lab test
SELECT full_name FROM patients WHERE patient_id IN (
  SELECT a.patient_id FROM lab_reports lr
  JOIN consultations c ON c.consultation_id = lr.consultation_id
  JOIN appointments a ON a.appointment_id = c.appointment_id
  WHERE lr.status = 'Ordered');

-- 6. Window function: running count of appointments per doctor
SELECT doctor_id, appointment_date,
       count(*) OVER (PARTITION BY doctor_id ORDER BY appointment_date, start_time) AS running_total
FROM appointments WHERE status <> 'Cancelled';

-- 7. CTE: most-prescribed medicines
WITH usage AS (
  SELECT m.name, count(*) AS times FROM prescription_items pi JOIN medicines m ON m.medicine_id = pi.medicine_id GROUP BY m.name)
SELECT * FROM usage ORDER BY times DESC LIMIT 5;

-- 8. Full medical history of one patient (consultation -> prescription -> items)
SELECT a.appointment_date, d.full_name AS doctor, c.diagnosis, m.name AS medicine, pi.dosage, pi.frequency, pi.duration_days
FROM consultations c
JOIN appointments a ON a.appointment_id = c.appointment_id
JOIN doctors d ON d.doctor_id = a.doctor_id
LEFT JOIN prescriptions pr ON pr.consultation_id = c.consultation_id
LEFT JOIN prescription_items pi ON pi.prescription_id = pr.prescription_id
LEFT JOIN medicines m ON m.medicine_id = pi.medicine_id
WHERE a.patient_id = 1 ORDER BY a.appointment_date DESC;

-- 9. TRANSACTION demo (rollback leaves no partial data)
BEGIN;
  INSERT INTO departments (name) VALUES ('Temp Dept');
  SELECT count(*) FROM departments;
ROLLBACK;
SELECT count(*) FROM departments;  -- unchanged

-- 10. Constraint demo: each of these must FAIL
-- INSERT INTO patients (full_name,date_of_birth,gender,phone) VALUES ('X','2000-01-01','Robot','9999999999');  -- CHECK gender
-- INSERT INTO appointments (patient_id,doctor_id,appointment_date,start_time,end_time) VALUES (1,1,CURRENT_DATE,'10:00','09:00'); -- CHECK end>start
-- DELETE FROM doctors WHERE doctor_id = 1;  -- FK RESTRICT if the doctor has appointments
