import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api, downloadFile, errMsg } from "../lib/api";
import { fmtDate } from "../lib/format";
import { Alert, Badge, Button, Card, Empty, Spinner, tdCls, thCls } from "../components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Item = ({ k, v }: { k: string; v: any }) => (
  <div><dt className="text-xs uppercase text-slate-400">{k}</dt><dd className="whitespace-pre-line text-sm text-slate-800">{v || "-"}</dd></div>
);

export default function ConsultationDetail() {
  const { id } = useParams();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api.get(`/consultations/${id}`).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))); }, [id]);

  const pdf = async () => { try { await downloadFile(`/consultations/${id}/pdf`, `consultation-${id}.pdf`); } catch (e) { setErr(errMsg(e)); } };

  if (err && !d) return <Alert msg={err} />;
  if (!d) return <Spinner />;
  const c = d.consultation;

  return (
    <>
      <Alert msg={err} />
      <Card title={`Consultation · ${fmtDate(c.appointment_date)}`} action={<Button onClick={pdf}>⬇ Download PDF</Button>}>
        <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Item k="Patient" v={`${c.patient_name} (${c.mrn})`} /><Item k="Doctor" v={`${c.doctor_name} · ${c.department}`} />
          <Item k="Allergies" v={c.allergies} /><Item k="Follow-up" v={fmtDate(c.follow_up_date)} />
          <Item k="BP" v={c.bp_systolic ? `${c.bp_systolic}/${c.bp_diastolic}` : null} /><Item k="Heart rate" v={c.heart_rate} />
          <Item k="Temp (°C)" v={c.temperature_c} /><Item k="Weight (kg)" v={c.weight_kg} />
        </dl>
        <dl className="mt-4 grid gap-4 md:grid-cols-3"><Item k="Chief complaint" v={c.chief_complaint} /><Item k="Diagnosis" v={c.diagnosis} /><Item k="Notes" v={c.notes} /></dl>
      </Card>
      <Card title="Prescription">
        {!d.prescription_items.length ? <Empty text="No medicines prescribed" /> : (
          <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className={thCls}>Medicine</th><th className={thCls}>Dosage</th><th className={thCls}>Frequency</th><th className={thCls}>Days</th><th className={thCls}>Instructions</th></tr></thead>
            <tbody className="divide-y">{d.prescription_items.map((i: any) => (
              <tr key={i.item_id}><td className={tdCls}>{i.medicine} <span className="text-xs text-slate-400">{i.form}</span></td><td className={tdCls}>{i.dosage}</td><td className={tdCls}>{i.frequency}</td><td className={tdCls}>{i.duration_days}</td><td className={tdCls}>{i.instructions ?? "-"}</td></tr>
            ))}</tbody></table></div>
        )}
      </Card>
      <Card title="Laboratory">
        {!d.lab_reports.length ? <Empty text="No tests ordered" /> : (
          <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className={thCls}>Test</th><th className={thCls}>Status</th><th className={thCls}>Result</th><th className={thCls}>Reference</th></tr></thead>
            <tbody className="divide-y">{d.lab_reports.map((l: any) => (
              <tr key={l.report_id}><td className={tdCls}>{l.test_name}</td><td className={tdCls}><Badge text={l.status} /></td><td className={tdCls}>{l.result_value ? `${l.result_value} ${l.unit ?? ""}` : "-"}</td><td className={tdCls}>{l.reference_range ?? "-"}</td></tr>
            ))}</tbody></table></div>
        )}
      </Card>
    </>
  );
}
