import { FormEvent, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { errMsg } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Alert, Button, Field, inputCls } from "../components/ui";

const DEMO = [
  ["Admin", "admin@ehrms.demo"],
  ["Doctor", "doctor1@ehrms.demo"],
  ["Receptionist", "reception@ehrms.demo"],
  ["Patient", "patient1@ehrms.demo"],
];

export default function Login() {
  const { user, signIn } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await signIn(email, password);
      nav("/");
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-600 to-slate-900 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">+ EHRMS</h1>
          <p className="text-sm text-slate-500">Electronic Health Record Management</p>
        </div>
        <Alert msg={err} />
        <Field label="Email"><input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input className={inputCls} type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Button className="w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
        <div className="border-t pt-3 text-xs text-slate-500">
          Demo accounts (password <code>Password@123</code>):
          <div className="mt-2 flex flex-wrap gap-2">
            {DEMO.map(([r, em]) => (
              <button type="button" key={r} className="rounded border px-2 py-1 hover:bg-slate-50" onClick={() => { setEmail(em); setPassword("Password@123"); }}>{r}</button>
            ))}
          </div>
        </div>
      </form>
    </div>
  );
}
