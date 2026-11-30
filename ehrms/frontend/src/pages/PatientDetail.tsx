import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { api, errMsg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { fmtDate } from "../lib/format";
import { Alert, Card, Empty, Spinner, tdCls, thCls } from "../components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
export function MyRecord() {
  const [id, setId] = useState<number | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api.get("/patients/me").then((r) => setId(r.data.patient_id)).catch((e) => setErr(errMsg(e))); }, []);
  if (err) return <Alert msg={err} />;
  return id ? <Navigate to={`/patients/${id}`} replace /> : <Spinner />;
}

const Item = ({ k, v }: { k: string; v: any }) => (
  <div><dt className="text-xs uppercase text-slate-400">{k}</dt><dd className="text-sm text-slate-800">{v || "-"}</dd></div>
);

export default function PatientDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [p, setP] = useState<any>(null);
  const [visits, setVisits] = useState<any[]>([]);
  const [appts, setAppts] = useState<any[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.get(`/patients/${id}`).then((r) => setP(r.data)).catch((e) => setErr(errMsg(e)));
    if (user?.role !== "Receptionist") api.get("/consultations", { params: { patient_id: id } }).then((r) => setVisits(r.data.items)).catch(() => {});
    api.get("/appointments", { params: { patient_id: id, limit: 10 } }).then((r) => setAppts(r.data.items)).catch(() => {});
  }, [id, user]);

  if (err) return <Alert msg={err} />;
  if (!p) return <Spinner />;

  return (
    <>
      <Card title={`${p.full_name}  ·  ${p.mrn}`}>
        <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Item k="Age / Gender" v={`${p.age} / ${p.gender}`} /><Item k="Blood group" v={p.blood_group} />
          <Item k="Phone" v={p.phone} /><Item k="Date of birth" v={fmtDate(p.date_of_birth)} />
          <Item k="Allergies" v={p.allergies} /><Item k="Emergency contact" v={[p.emergency_contact_name, p.emergency_contact_phone].filter(Boolean).join(" · ")} />
          <Item k="Portal login" v={p.email} /><Item k="Address" v={p.address} />
        </dl>
      </Card>
      {user?.role !== "Receptionist" && (
        <Card title="Consultation history">
          {!visits.length ? <Empty text="No consultations yet" /> : (
            <div className="overflow-x-auto"><table className="w-full">
              <thead><tr><th className={thCls}>Date</th><th className={thCls}>Doctor</th><th className={thCls}>Department</th><th className={thCls}>Diagnosis</th><th /></tr></thead>
              <tbody className="divide-y">{visits.map((v) => (
                <tr key={v.consultation_id}><td className={tdCls}>{fmtDate(v.appointment_date)}</td><td className={tdCls}>{v.doctor_name}</td><td className={tdCls}>{v.department}</td><td className={tdCls}>{v.diagnosis}</td>
                  <td className={tdCls}><Link className="text-teal-700 hover:underline" to={`/consultations/${v.consultation_id}`}>Open</Link></td></tr>
              ))}</tbody></table></div>
          )}
        </Card>
      )}
      <Card title="Recent appointments">
        {!appts.length ? <Empty text="No appointments" /> : (
          <ul className="divide-y text-sm">{appts.map((a) => (
            <li key={a.appointment_id} className="flex justify-between py-2"><span>{fmtDate(a.appointment_date)} {a.start_time.slice(0, 5)} · {a.doctor_name}</span><span className="text-slate-500">{a.status}</span></li>
          ))}</ul>
        )}
      </Card>
    </>
  );
}
