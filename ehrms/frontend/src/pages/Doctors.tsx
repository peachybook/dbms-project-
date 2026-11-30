import { FormEvent, useEffect, useState } from "react";
import { api, errMsg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Alert, Button, Card, Empty, Field, Modal, inputCls } from "../components/ui";

interface Doc { doctor_id: number; full_name: string; department: string; license_no: string; phone: string; consultation_fee: number; years_experience: number }
interface Dep { department_id: number; name: string }

export default function Doctors() {
  const { user } = useAuth();
  const [docs, setDocs] = useState<Doc[]>([]);
  const [deps, setDeps] = useState<Dep[]>([]);
  const [search, setSearch] = useState("");
  const [dep, setDep] = useState("");
  const [err, setErr] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => { api.get("/doctors/departments").then((r) => setDeps(r.data)).catch(() => {}); }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      api.get("/doctors", { params: { search: search || undefined, department_id: dep || undefined } })
        .then((r) => { setDocs(r.data); setErr(""); }).catch((e) => setErr(errMsg(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [search, dep, reload]);

  return (
    <Card title="Doctors" action={user?.role === "Admin" && <Button onClick={() => setShowAdd(true)}>+ Add doctor</Button>}>
      <div className="mb-3 grid gap-2 sm:grid-cols-2">
        <input className={inputCls} placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={inputCls} value={dep} onChange={(e) => setDep(e.target.value)}>
          <option value="">All departments</option>{deps.map((d) => <option key={d.department_id} value={d.department_id}>{d.name}</option>)}
        </select>
      </div>
      <Alert msg={err} />
      {!docs.length ? <Empty text="No doctors found" /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {docs.map((d) => (
            <div key={d.doctor_id} className="rounded-xl border p-4">
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-teal-100 font-bold text-teal-700">{d.full_name.replace("Dr. ", "")[0]}</div>
              <p className="font-semibold text-slate-800">{d.full_name}</p>
              <p className="text-sm text-teal-700">{d.department}</p>
              <p className="mt-1 text-xs text-slate-500">{d.years_experience} yrs experience · Fee ₹{d.consultation_fee}</p>
              <p className="text-xs text-slate-400">{d.license_no}</p>
            </div>
          ))}
        </div>
      )}
      {showAdd && <AddDoctor deps={deps} onClose={() => setShowAdd(false)} onDone={() => { setShowAdd(false); setReload((x) => x + 1); }} />}
    </Card>
  );
}

function AddDoctor({ deps, onClose, onDone }: { deps: Dep[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ full_name: "Dr. ", email: "", password: "", department_id: "", license_no: "", phone: "", consultation_fee: "500", years_experience: "0" });
  const [err, setErr] = useState("");
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post("/doctors", { ...f, department_id: Number(f.department_id), consultation_fee: Number(f.consultation_fee), years_experience: Number(f.years_experience) });
      onDone();
    } catch (ex) { setErr(errMsg(ex)); }
  };
  return (
    <Modal title="Add doctor" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Alert msg={err} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name"><input required className={inputCls} value={f.full_name} onChange={set("full_name")} /></Field>
          <Field label="Department"><select required className={inputCls} value={f.department_id} onChange={set("department_id")}><option value="">Select…</option>{deps.map((d) => <option key={d.department_id} value={d.department_id}>{d.name}</option>)}</select></Field>
          <Field label="Login email"><input required type="email" className={inputCls} value={f.email} onChange={set("email")} /></Field>
          <Field label="Password (min 8)"><input required type="password" className={inputCls} value={f.password} onChange={set("password")} /></Field>
          <Field label="License no."><input required className={inputCls} value={f.license_no} onChange={set("license_no")} /></Field>
          <Field label="Phone"><input required className={inputCls} value={f.phone} onChange={set("phone")} /></Field>
          <Field label="Consultation fee (₹)"><input required type="number" min="0" className={inputCls} value={f.consultation_fee} onChange={set("consultation_fee")} /></Field>
          <Field label="Years of experience"><input required type="number" min="0" max="60" className={inputCls} value={f.years_experience} onChange={set("years_experience")} /></Field>
        </div>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button>Save</Button></div>
      </form>
    </Modal>
  );
}
