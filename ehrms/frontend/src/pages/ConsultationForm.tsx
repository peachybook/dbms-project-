import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, errMsg } from "../lib/api";
import { fmtDate } from "../lib/format";
import { Alert, Button, Card, Field, Spinner, inputCls } from "../components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const emptyRx = () => ({ medicine_id: "", dosage: "", frequency: "1-0-1", duration_days: "5", instructions: "" });
const num = (v: string) => (v === "" ? null : Number(v));

export default function ConsultationForm() {
  const { appointmentId } = useParams();
  const nav = useNavigate();
  const [appt, setAppt] = useState<any>(null);
  const [patient, setPatient] = useState<any>(null);
  const [meds, setMeds] = useState<any[]>([]);
  const [tests, setTests] = useState<any[]>([]);
  const [f, setF] = useState({ chief_complaint: "", diagnosis: "", notes: "", bp_systolic: "", bp_diastolic: "", heart_rate: "", temperature_c: "", weight_kg: "", follow_up_date: "", rx_notes: "" });
  const [rx, setRx] = useState([emptyRx()]);
  const [labIds, setLabIds] = useState<number[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    api.get(`/appointments/${appointmentId}`).then(async (r) => {
      setAppt(r.data);
      setPatient((await api.get(`/patients/${r.data.patient_id}`)).data);
    }).catch((e) => setErr(errMsg(e)));
    api.get("/catalog/medicines").then((r) => setMeds(r.data));
    api.get("/catalog/lab-tests").then((r) => setTests(r.data));
  }, [appointmentId]);

  const setRow = (i: number, k: string, v: string) => setRx(rx.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const items = rx.filter((r) => r.medicine_id).map((r) => ({ medicine_id: Number(r.medicine_id), dosage: r.dosage, frequency: r.frequency, duration_days: Number(r.duration_days), instructions: r.instructions || null }));
    try {
      const { data } = await api.post("/consultations", {
        appointment_id: Number(appointmentId), chief_complaint: f.chief_complaint, diagnosis: f.diagnosis, notes: f.notes || null,
        bp_systolic: num(f.bp_systolic), bp_diastolic: num(f.bp_diastolic), heart_rate: num(f.heart_rate),
        temperature_c: num(f.temperature_c), weight_kg: num(f.weight_kg), follow_up_date: f.follow_up_date || null,
        prescription: items.length ? { notes: f.rx_notes || null, items } : null, lab_test_ids: labIds,
      });
      nav(`/consultations/${data.consultation_id}`);
    } catch (ex) { setErr(errMsg(ex)); setBusy(false); }
  };

  if (!appt || !patient) return err ? <Alert msg={err} /> : <Spinner />;

  return (
    <form onSubmit={submit} className="space-y-4">
      <Card title={`New consultation - ${appt.patient_name} (${appt.mrn})`}>
        <p className="text-sm text-slate-500">{fmtDate(appt.appointment_date)} {appt.start_time.slice(0, 5)} · {appt.reason ?? "No reason given"}</p>
        {patient.allergies && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">⚠ Allergies: {patient.allergies}</p>}
      </Card>
      <Alert msg={err} />
      <Card title="Vitals">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Field label="BP systolic"><input type="number" className={inputCls} value={f.bp_systolic} onChange={set("bp_systolic")} /></Field>
          <Field label="BP diastolic"><input type="number" className={inputCls} value={f.bp_diastolic} onChange={set("bp_diastolic")} /></Field>
          <Field label="Heart rate"><input type="number" className={inputCls} value={f.heart_rate} onChange={set("heart_rate")} /></Field>
          <Field label="Temp (°C)"><input type="number" step="0.1" className={inputCls} value={f.temperature_c} onChange={set("temperature_c")} /></Field>
          <Field label="Weight (kg)"><input type="number" step="0.1" className={inputCls} value={f.weight_kg} onChange={set("weight_kg")} /></Field>
        </div>
      </Card>
      <Card title="Clinical findings">
        <div className="space-y-3">
          <Field label="Chief complaint *"><textarea required rows={2} className={inputCls} value={f.chief_complaint} onChange={set("chief_complaint")} /></Field>
          <Field label="Diagnosis *"><textarea required rows={2} className={inputCls} value={f.diagnosis} onChange={set("diagnosis")} /></Field>
          <Field label="Notes"><textarea rows={2} className={inputCls} value={f.notes} onChange={set("notes")} /></Field>
          <Field label="Follow-up date"><input type="date" className={inputCls} value={f.follow_up_date} onChange={set("follow_up_date")} /></Field>
        </div>
      </Card>
      <Card title="Prescription" action={<Button type="button" variant="ghost" onClick={() => setRx([...rx, emptyRx()])}>+ Add medicine</Button>}>
        <div className="space-y-3">
          {rx.map((r, i) => (
            <div key={i} className="grid gap-2 rounded-lg border p-3 md:grid-cols-12">
              <select className={`${inputCls} md:col-span-4`} value={r.medicine_id} onChange={(e) => setRow(i, "medicine_id", e.target.value)}>
                <option value="">Medicine…</option>{meds.map((m) => <option key={m.medicine_id} value={m.medicine_id}>{m.name} {m.strength}</option>)}
              </select>
              <input className={`${inputCls} md:col-span-2`} placeholder="Dosage" value={r.dosage} onChange={(e) => setRow(i, "dosage", e.target.value)} required={!!r.medicine_id} />
              <input className={`${inputCls} md:col-span-2`} placeholder="1-0-1" value={r.frequency} onChange={(e) => setRow(i, "frequency", e.target.value)} />
              <input type="number" min="1" className={`${inputCls} md:col-span-1`} placeholder="Days" value={r.duration_days} onChange={(e) => setRow(i, "duration_days", e.target.value)} />
              <input className={`${inputCls} md:col-span-2`} placeholder="Instructions" value={r.instructions} onChange={(e) => setRow(i, "instructions", e.target.value)} />
              <button type="button" className="text-rose-600 md:col-span-1" onClick={() => setRx(rx.length > 1 ? rx.filter((_, j) => j !== i) : [emptyRx()])}>Remove</button>
            </div>
          ))}
          <Field label="Prescription notes"><input className={inputCls} value={f.rx_notes} onChange={set("rx_notes")} /></Field>
        </div>
      </Card>
      <Card title="Order lab tests">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {tests.map((t) => (
            <label key={t.test_id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={labIds.includes(t.test_id)} onChange={(e) => setLabIds(e.target.checked ? [...labIds, t.test_id] : labIds.filter((x) => x !== t.test_id))} />
              {t.name}
            </label>
          ))}
        </div>
      </Card>
      <div className="flex justify-end"><Button disabled={busy}>{busy ? "Saving…" : "Save consultation"}</Button></div>
    </form>
  );
}
