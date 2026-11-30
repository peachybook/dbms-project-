import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, errMsg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { fmtDate } from "../lib/format";
import { Alert, Badge, Button, Card, Empty, Field, Modal, Pager, inputCls, tdCls, thCls } from "../components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
const LIMIT = 10;

export default function LabReports() {
  const { user } = useAuth();
  const canEnter = user?.role === "Doctor" || user?.role === "Admin";
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<any>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    api.get("/lab-reports", { params: { status: status || undefined, limit: LIMIT, offset } })
      .then((r) => { setRows(r.data.items); setTotal(r.data.total); setErr(""); }).catch((e) => setErr(errMsg(e)));
  }, [status, offset, reload]);

  return (
    <Card title="Laboratory reports" action={
      <select className={`${inputCls} w-40`} value={status} onChange={(e) => { setStatus(e.target.value); setOffset(0); }}>
        <option value="">All</option><option>Ordered</option><option>Completed</option></select>}>
      <Alert msg={err} />
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead><tr><th className={thCls}>Ordered</th><th className={thCls}>Patient</th><th className={thCls}>Test</th><th className={thCls}>Status</th><th className={thCls}>Result</th><th className={thCls}>Reference</th><th /></tr></thead>
          <tbody className="divide-y">{rows.map((r) => (
            <tr key={r.report_id}>
              <td className={tdCls}>{fmtDate(r.ordered_at)}</td>
              <td className={tdCls}>{r.patient_name}<div className="text-xs text-slate-400">{r.mrn}</div></td>
              <td className={tdCls}>{r.test_name}</td><td className={tdCls}><Badge text={r.status} /></td>
              <td className={tdCls}>{r.result_value ? `${r.result_value} ${r.unit ?? ""}` : "-"}</td><td className={tdCls}>{r.reference_range ?? "-"}</td>
              <td className={`${tdCls} space-x-2 whitespace-nowrap`}>
                {canEnter && r.status === "Ordered" && <button className="text-teal-700 hover:underline" onClick={() => setEdit(r)}>Enter result</button>}
                <Link className="text-slate-500 hover:underline" to={`/consultations/${r.consultation_id}`}>Visit</Link>
              </td>
            </tr>))}</tbody>
        </table>
        {!rows.length && <Empty text="No lab reports" />}
      </div>
      <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
      {edit && <Result row={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); setReload((x) => x + 1); }} />}
    </Card>
  );
}

function Result({ row, onClose, onDone }: { row: any; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState("");
  const [remarks, setRemarks] = useState("");
  const [err, setErr] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try { await api.patch(`/lab-reports/${row.report_id}`, { result_value: v, remarks: remarks || null }); onDone(); } catch (ex) { setErr(errMsg(ex)); }
  };
  return (
    <Modal title={`${row.test_name} - ${row.patient_name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Alert msg={err} />
        <p className="text-sm text-slate-500">Reference: {row.reference_range ?? "-"} {row.unit}</p>
        <Field label="Result value"><input required className={inputCls} value={v} onChange={(e) => setV(e.target.value)} /></Field>
        <Field label="Remarks"><input className={inputCls} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button>Save result</Button></div>
      </form>
    </Modal>
  );
}
