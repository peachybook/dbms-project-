import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { api, login as apiLogin, Role } from "./api";

export interface User {
  user_id: number;
  email: string;
  role: Role;
  full_name: string;
}
interface Ctx {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
}

const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMe = async () => {
    try {
      const { data } = await api.get<User>("/auth/me");
      setUser(data);
    } catch {
      localStorage.removeItem("token");
      setUser(null);
    }
  };

  useEffect(() => {
    (localStorage.getItem("token") ? loadMe() : Promise.resolve()).finally(() => setLoading(false));
  }, []);

  const signIn = async (email: string, password: string) => {
    const r = await apiLogin(email, password);
    localStorage.setItem("token", r.access_token);
    await loadMe();
  };
  const signOut = () => {
    localStorage.removeItem("token");
    setUser(null);
  };

  return <AuthCtx.Provider value={{ user, loading, signIn, signOut }}>{children}</AuthCtx.Provider>;
}
