import axios from "axios";

export type Role = "Admin" | "Doctor" | "Patient" | "Receptionist";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:8000/api",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const isLogin = error.config?.url?.includes("/auth/login");
    if (error.response?.status === 401 && !isLogin) {
      localStorage.removeItem("token");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

export interface LoginResult {
  access_token: string;
  token_type: string;
  role: Role;
  email: string;
}

// FastAPI's OAuth2 login expects form data with the fields "username" and "password"
export async function login(email: string, password: string): Promise<LoginResult> {
  const body = new URLSearchParams({ username: email, password });
  const { data } = await api.post<LoginResult>("/auth/login", body);
  return data;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function errMsg(e: unknown): string {
  const d = (e as any)?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => `${(x.loc ?? []).slice(1).join(".")}: ${x.msg}`).join("; ");
  return "Something went wrong. Is the backend running?";
}

export async function downloadFile(url: string, filename: string) {
  const res = await api.get(url, { responseType: "blob" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(res.data);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
