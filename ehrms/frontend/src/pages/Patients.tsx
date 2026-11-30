import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, errMsg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { fmtDate } from "../lib/format";
import { Alert, Button, Card, Empty, Field, Modal, Pager, inputCls, tdCls, thCls } from "../components/ui";

const LIMIT = 10;
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
interface Row { patient_id: number; mrn: string; full_name: string; age: number; gender: string; blood_group: string | null; phone: string; created_at: string }

export default function Patients() {
  const { user } = useAuth();
  const canAdd = user?.role === "Admin" || user?.role === "Receptionist";
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [gender, setGender] = useState("");
  const [bg, setBg] = useState("");
  const [err, setErr] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => { setQ(search); setOffset(0); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    api.get("/patients", { params: { search: q || undefined, gender: gender || undefined, blood_group: bg || undefined, limit: LIMIT, offset } })
      .then((r) => { setRows(r.data.items); setTotal(r.data.total); setErr(""); })
      .catch((e) => setErr(errMsg(e)));
  }, [q, gender, bg, offset, reload]);

  return (
    <Card title="Patients" action={canAdd && <Button onClick={() => setShowAdd(true)}>+ Add patient</Button>}>
      <div className="mb-3 grid gap-2 sm:grid-cols-3">
        <input className={inputCls} placeholder="Search name, MRN or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={inputCls} value={gender} onChange={(e) => { setGender(e.target.value); setOffset(0); }}>
          <option value="">All genders</option><option>Male</option><option>Female</option><option>Other</option>
        </select>
        <select className={inputCls} value={bg} onChange={(e) => { setBg(e.target.value); setOffset(0); }}>
          <option value="">All blood groups</option>{BLOOD.map((b) => <option key={b}>{b}</option>)}
        </select>
      </div>
      <Alert msg={err} />
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead><tr><th className={thCls}>MRN</th><th className={thCls}>Name</th><th className={thCls}>Age</th><th className={thCls}>Gender</th><th className={thCls}>Blood</th><th className={thCls}>Phone</th><th className={thCls}>Registered</th></tr></thead>
          <tbody className="divide-y">
            {rows.map((p) => (
              <tr key={p.patient_id} className="hover:bg-slate-50">
                <td className={tdCls}>{p.mrn}</td>
                <td className={tdCls}><Link className="font-medium text-teal-700 hover:underline" to={`/patients/${p.patient_id}`}>{p.full_name}</Link></td>
                <td className={tdCls}>{p.age}</td><td className={tdCls}>{p.gender}</td><td className={tdCls}>{p.blood_group ?? "-"}</td>
                <td className={tdCls}>{p.phone}</td><td className={tdCls}>{fmtDate(p.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <Empty text="No patients found" />}
      </div>
      <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
      {showAdd && <AddPatient onClose={() => setShowAdd(false)} onDone={() => { setShowAdd(false); setReload((x) => x + 1); }} />}
    </Card>
  );
}

function AddPatient({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ full_name: "", date_of_birth: "", gender: "Male", blood_group: "", phone: "", address: "", allergies: "", emergency_contact_name: "", emergency_contact_phone: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === "" ? null : v]));
    try { await api.post("/patients", body); onDone(); } catch (ex) { setErr(errMsg(ex)); }
  };

  return (
    <Modal title="Register patient" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Alert msg={err} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name *"><input required className={inputCls} value={f.full_name} onChange={set("full_name")} /></Field>
          <Field label="Date of birth *"><input required type="date" className={inputCls} value={f.date_of_birth} onChange={set("date_of_birth")} /></Field>
          <Field label="Gender *"><select className={inputCls} value={f.gender} onChange={set("gender")}><option>Male</option><option>Female</option><option>Other</option></select></Field>
          <Field label="Blood group"><select className={inputCls} value={f.blood_group} onChange={set("blood_group")}><option value="">Unknown</option>{BLOOD.map((b) => <option key={b}>{b}</option>)}</select></Field>
          <Field label="Phone * (10-13 digits)"><input required className={inputCls} value={f.phone} onChange={set("phone")} /></Field>
          <Field label="Allergies"><input className={inputCls} value={f.allergies} onChange={set("allergies")} /></Field>
          <Field label="Emergency contact"><input className={inputCls} value={f.emergency_contact_name} onChange={set("emergency_contact_name")} /></Field>
          <Field label="Emergency phone"><input className={inputCls} value={f.emergency_contact_phone} onChange={set("emergency_contact_phone")} /></Field>
        </div>
        <Field label="Address"><textarea className={inputCls} rows={2} value={f.address} onChange={set("address")} /></Field>
        <div className="rounded-lg bg-slate-50 p-3">
          <p className="mb-2 text-xs text-slate-500">Optional: create a patient portal login</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Email"><input type="email" className={inputCls} value={f.email} onChange={set("email")} /></Field>
            <Field label="Password (min 8)"><input type="password" className={inputCls} value={f.password} onChange={set("password")} /></Field>
          </div>
        </div>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button>Save</Button></div>
      </form>
    </Modal>
  );
}
