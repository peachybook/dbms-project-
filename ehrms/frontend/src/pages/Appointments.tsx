import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, errMsg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { fmtDate, fmtTime, todayStr } from "../lib/format";
import { Alert, Badge, Button, Card, Empty, Field, Modal, Pager, inputCls, tdCls, thCls } from "../components/ui";

const LIMIT = 10;
interface Row { appointment_id: number; appointment_date: string; start_time: string; status: string; reason: string | null; patient_name: string; mrn: string; doctor_name: string; department: string }

export default function Appointments() {
  const { user } = useAuth();
  const role = user!.role;
  const canBook = role !== "Doctor";
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [showBook, setShowBook] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => { const t = setTimeout(() => { setQ(search); setOffset(0); }, 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => {
    api.get("/appointments", { params: { status: status || undefined, date_from: from || undefined, date_to: to || undefined, search: q || undefined, limit: LIMIT, offset } })
      .then((r) => { setRows(r.data.items); setTotal(r.data.total); setErr(""); }).catch((e) => setErr(errMsg(e)));
  }, [status, from, to, q, offset, reload]);

  const change = async (id: number, s: string) => {
    if (!confirm(`Mark this appointment as ${s}?`)) return;
    try { await api.patch(`/appointments/${id}/status`, { status: s }); setReload((x) => x + 1); } catch (e) { setErr(errMsg(e)); }
  };

  return (
    <Card title="Appointments" action={canBook && <Button onClick={() => setShowBook(true)}>+ Book appointment</Button>}>
      <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {role !== "Patient" && <input className={inputCls} placeholder="Search patient / MRN" value={search} onChange={(e) => setSearch(e.target.value)} />}
        <select className={inputCls} value={status} onChange={(e) => { setStatus(e.target.value); setOffset(0); }}>
          <option value="">All statuses</option><option>Scheduled</option><option>Completed</option><option>Cancelled</option><option>No-Show</option>
        </select>
        <input type="date" className={inputCls} value={from} onChange={(e) => { setFrom(e.target.value); setOffset(0); }} title="From" />
        <input type="date" className={inputCls} value={to} onChange={(e) => { setTo(e.target.value); setOffset(0); }} title="To" />
      </div>
      <Alert msg={err} />
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead><tr><th className={thCls}>Date</th><th className={thCls}>Time</th><th className={thCls}>Patient</th><th className={thCls}>Doctor</th><th className={thCls}>Reason</th><th className={thCls}>Status</th><th className={thCls}>Actions</th></tr></thead>
          <tbody className="divide-y">
            {rows.map((a) => (
              <tr key={a.appointment_id} className="hover:bg-slate-50">
                <td className={tdCls}>{fmtDate(a.appointment_date)}</td><td className={tdCls}>{fmtTime(a.start_time)}</td>
                <td className={tdCls}>{a.patient_name}<div className="text-xs text-slate-400">{a.mrn}</div></td>
                <td className={tdCls}>{a.doctor_name}<div className="text-xs text-slate-400">{a.department}</div></td>
                <td className={tdCls}>{a.reason ?? "-"}</td><td className={tdCls}><Badge text={a.status} /></td>
                <td className={`${tdCls} space-x-2 whitespace-nowrap`}>
                  {a.status === "Scheduled" && role === "Doctor" && <Link className="text-teal-700 hover:underline" to={`/consultations/new/${a.appointment_id}`}>Consult</Link>}
                  {a.status === "Scheduled" && role !== "Patient" && <button className="text-amber-700 hover:underline" onClick={() => change(a.appointment_id, "No-Show")}>No-show</button>}
                  {a.status === "Scheduled" && <button className="text-rose-600 hover:underline" onClick={() => change(a.appointment_id, "Cancelled")}>Cancel</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <Empty text="No appointments found" />}
      </div>
      <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
      {showBook && <Book onClose={() => setShowBook(false)} onDone={() => { setShowBook(false); setReload((x) => x + 1); }} />}
    </Card>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function Book({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { user } = useAuth();
  const staff = user!.role !== "Patient";
  const [patients, setPatients] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [slots, setSlots] = useState<string[]>([]);
  const [f, setF] = useState({ patient_id: "", doctor_id: "", appointment_date: "", start_time: "", reason: "" });
  const [err, setErr] = useState("");

  useEffect(() => {
    api.get("/doctors").then((r) => setDoctors(r.data));
    if (staff) api.get("/patients", { params: { limit: 100 } }).then((r) => setPatients(r.data.items));
  }, [staff]);

  useEffect(() => {
    setF((p) => ({ ...p, start_time: "" }));
    if (f.doctor_id && f.appointment_date)
      api.get(`/doctors/${f.doctor_id}/slots`, { params: { date: f.appointment_date } }).then((r) => setSlots(r.data.available)).catch((e) => setErr(errMsg(e)));
    else setSlots([]);
  }, [f.doctor_id, f.appointment_date]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post("/appointments", {
        patient_id: staff ? Number(f.patient_id) : undefined, doctor_id: Number(f.doctor_id),
        appointment_date: f.appointment_date, start_time: f.start_time, reason: f.reason || undefined,
      });
      onDone();
    } catch (ex) { setErr(errMsg(ex)); }
  };

  return (
    <Modal title="Book appointment" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Alert msg={err} />
        {staff && (
          <Field label="Patient"><select required className={inputCls} value={f.patient_id} onChange={(e) => setF({ ...f, patient_id: e.target.value })}>
            <option value="">Select patient…</option>{patients.map((p) => <option key={p.patient_id} value={p.patient_id}>{p.full_name} ({p.mrn})</option>)}</select></Field>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Doctor"><select required className={inputCls} value={f.doctor_id} onChange={(e) => setF({ ...f, doctor_id: e.target.value })}>
            <option value="">Select doctor…</option>{doctors.map((d) => <option key={d.doctor_id} value={d.doctor_id}>{d.full_name} - {d.department}</option>)}</select></Field>
          <Field label="Date"><input required type="date" min={todayStr()} className={inputCls} value={f.appointment_date} onChange={(e) => setF({ ...f, appointment_date: e.target.value })} /></Field>
        </div>
        <Field label="Available slots">
          {slots.length === 0 ? <p className="text-sm text-slate-400">{f.doctor_id && f.appointment_date ? "No free slots on this date" : "Choose doctor and date first"}</p> : (
            <div className="flex flex-wrap gap-2">{slots.map((s) => (
              <button type="button" key={s} onClick={() => setF({ ...f, start_time: s })}
                className={`rounded-lg border px-3 py-1 text-sm ${f.start_time === s ? "border-teal-600 bg-teal-600 text-white" : "hover:bg-slate-50"}`}>{s}</button>
            ))}</div>
          )}
        </Field>
        <Field label="Reason"><input className={inputCls} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!f.start_time}>Book</Button></div>
      </form>
    </Modal>
  );
}
