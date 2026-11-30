from datetime import date, time
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

Gender = Literal["Male", "Female", "Other"]
BloodGroup = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
PHONE_PATTERN = r"^\+?[0-9]{10,13}$"


class PatientCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    date_of_birth: date
    gender: Gender
    blood_group: BloodGroup | None = None
    phone: str = Field(pattern=PHONE_PATTERN)
    address: str | None = None
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = Field(default=None, pattern=PHONE_PATTERN)
    allergies: str | None = None
    # optional portal login for the patient
    email: EmailStr | None = None
    password: str | None = Field(default=None, min_length=8, max_length=72)

    @field_validator("date_of_birth")
    @classmethod
    def dob_not_in_future(cls, v: date) -> date:
        if v > date.today():
            raise ValueError("date_of_birth cannot be in the future")
        return v

    @model_validator(mode="after")
    def email_and_password_together(self):
        if bool(self.email) != bool(self.password):
            raise ValueError("Provide both email and password, or neither")
        return self


class PatientUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    blood_group: BloodGroup | None = None
    phone: str | None = Field(default=None, pattern=PHONE_PATTERN)
    address: str | None = None
    emergency_contact_name: str | None = None
    emergency_contact_phone: str | None = Field(default=None, pattern=PHONE_PATTERN)
    allergies: str | None = None


class DoctorCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    full_name: str = Field(min_length=2, max_length=120)
    department_id: int
    license_no: str = Field(min_length=3, max_length=40)
    phone: str = Field(pattern=PHONE_PATTERN)
    consultation_fee: float = Field(ge=0)
    years_experience: int = Field(ge=0, le=60)


class AppointmentCreate(BaseModel):
    patient_id: int | None = None  # required for staff; ignored for patients (they book for themselves)
    doctor_id: int
    appointment_date: date
    start_time: time
    reason: str | None = Field(default=None, max_length=500)


class StatusUpdate(BaseModel):
    status: Literal["Completed", "Cancelled", "No-Show"]


class PrescriptionItemIn(BaseModel):
    medicine_id: int
    dosage: str = Field(min_length=1, max_length=40)
    frequency: str = Field(min_length=1, max_length=40)
    duration_days: int = Field(gt=0, le=365)
    instructions: str | None = None


class PrescriptionIn(BaseModel):
    notes: str | None = None
    items: list[PrescriptionItemIn] = Field(min_length=1)


class ConsultationCreate(BaseModel):
    appointment_id: int
    chief_complaint: str = Field(min_length=2)
    diagnosis: str = Field(min_length=2)
    notes: str | None = None
    bp_systolic: int | None = Field(default=None, ge=40, le=300)
    bp_diastolic: int | None = Field(default=None, ge=20, le=200)
    heart_rate: int | None = Field(default=None, ge=20, le=250)
    temperature_c: float | None = Field(default=None, ge=30, le=45)
    weight_kg: float | None = Field(default=None, gt=0, le=500)
    follow_up_date: date | None = None
    prescription: PrescriptionIn | None = None
    lab_test_ids: list[int] = []


class LabResultUpdate(BaseModel):
    result_value: str = Field(min_length=1, max_length=200)
    remarks: str | None = None
