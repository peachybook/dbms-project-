"""Clinic working hours. Fixed for the MVP (a doctor_schedules table is a good advanced feature)."""
from datetime import date, datetime, time, timedelta

WORK_START = time(9, 0)
WORK_END = time(17, 0)
SLOT_MINUTES = 30


def all_slots() -> list[time]:
    cur = datetime.combine(date.today(), WORK_START)
    end = datetime.combine(date.today(), WORK_END)
    slots = []
    while cur < end:
        slots.append(cur.time())
        cur += timedelta(minutes=SLOT_MINUTES)
    return slots


def slot_end(start: time) -> time:
    return (datetime.combine(date.today(), start) + timedelta(minutes=SLOT_MINUTES)).time()
