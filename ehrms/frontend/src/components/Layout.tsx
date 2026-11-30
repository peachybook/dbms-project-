import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import type { Role } from "../lib/api";

const ALL: Role[] = ["Admin", "Doctor", "Patient", "Receptionist"];
const NAV: { to: string; label: string; roles: Role[] }[] = [
  { to: "/", label: "Dashboard", roles: ALL },
  { to: "/patients", label: "Patients", roles: ["Admin", "Doctor", "Receptionist"] },
  { to: "/my-record", label: "My Record", roles: ["Patient"] },
  { to: "/doctors", label: "Doctors", roles: ALL },
  { to: "/appointments", label: "Appointments", roles: ALL },
  { to: "/labs", label: "Lab Reports", roles: ["Admin", "Doctor", "Patient"] },
];

export default function Layout() {
  const { user, signOut } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  if (!user) return null;

  return (
    <div className="min-h-screen md:flex">
      <aside className={`${open ? "block" : "hidden"} w-full bg-slate-900 p-4 text-slate-200 md:block md:w-60 md:shrink-0`}>
        <div className="mb-6 text-xl font-bold text-white">+ EHRMS</div>
        <nav className="space-y-1">
          {NAV.filter((n) => n.roles.includes(user.role)).map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === "/"}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `block rounded-lg px-3 py-2 text-sm ${isActive ? "bg-teal-600 text-white" : "hover:bg-slate-800"}`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex-1">
        <header className="flex items-center justify-between border-b bg-white px-4 py-3">
          <button className="md:hidden" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="text-slate-600">{user.full_name} <span className="rounded bg-teal-50 px-2 py-0.5 text-xs text-teal-700">{user.role}</span></span>
            <button className="text-slate-500 hover:text-rose-600" onClick={() => { signOut(); nav("/login"); }}>Logout</button>
          </div>
        </header>
        <main className="mx-auto max-w-6xl space-y-4 p-4"><Outlet /></main>
      </div>
    </div>
  );
}
