import { useEffect, useState } from "react";
import { api, errMsg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Alert, Card, Empty, Spinner } from "../components/ui";

interface Stat { label: string; value: number }
interface Data { cards: Stat[]; by_status: Stat[]; daily: Stat[]; by_department: Stat[] }

function Bars({ data, color = "bg-teal-500" }: { data: Stat[]; color?: string }) {
  if (!data.length) return <Empty text="No data yet" />;
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="space-y-2">
      {data.map((d) => (
        <div key={d.label} className="flex items-center gap-3 text-sm">
          <span className="w-24 shrink-0 truncate text-slate-600">{d.label}</span>
          <div className="h-3 flex-1 rounded bg-slate-100">
            <div className={`h-3 rounded ${color}`} style={{ width: `${(d.value / max) * 100}%` }} />
          </div>
          <span className="w-8 text-right font-medium">{d.value}</span>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.get<Data>("/dashboard").then((r) => setData(r.data)).catch((e) => setErr(errMsg(e)));
  }, []);

  if (err) return <Alert msg={err} />;
  if (!data) return <Spinner />;

  return (
    <>
      <h1 className="text-2xl font-bold text-slate-800">Welcome, {user?.full_name}</h1>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {data.cards.map((c) => (
          <Card key={c.label}>
            <p className="text-sm text-slate-500">{c.label}</p>
            <p className="mt-1 text-3xl font-bold text-teal-700">{c.value}</p>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Appointments - last 7 days"><Bars data={data.daily} /></Card>
        <Card title="Appointments by status"><Bars data={data.by_status} color="bg-indigo-500" /></Card>
        {data.by_department.length > 0 && <Card title="Appointments by department"><Bars data={data.by_department} color="bg-amber-500" /></Card>}
      </div>
    </>
  );
}
