import React, { createContext, useContext, useState, useEffect } from "react";
import { useToast } from "@/components/ui/use-toast";

// --- Static admin credentials -------------------------------------------------
// Login is intentionally hardcoded to a single admin account (no Supabase Auth).
const ADMIN_EMAIL = "sagarshegunasi2664@gmail.com";
const ADMIN_PASSWORD = "NimmiSagar@143";
const STORAGE_KEY = "portfolio_admin_auth";
// -----------------------------------------------------------------------------

type AuthUser = { email: string } | null;

type AuthContextType = {
  user: AuthUser;
  session: null;
  isAdmin: boolean;
  signUp: (email: string, password: string) => Promise<{ error: any }>;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  loading: boolean;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  // Restore a persisted static session on mount
  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) === "true") {
        setUser({ email: ADMIN_EMAIL });
        setIsAdmin(true);
      }
    } catch {
      /* ignore storage errors */
    }
    setLoading(false);
  }, []);

  const signIn = async (email: string, password: string) => {
    const emailOk = email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
    const passwordOk = password === ADMIN_PASSWORD;

    if (emailOk && passwordOk) {
      try {
        localStorage.setItem(STORAGE_KEY, "true");
      } catch {
        /* ignore storage errors */
      }
      setUser({ email: ADMIN_EMAIL });
      setIsAdmin(true);
      toast({ title: "Login successful", description: "Welcome back!" });
      return { error: null };
    }

    const error = { message: "Invalid email or password" };
    toast({
      title: "Login failed",
      description: error.message,
      variant: "destructive",
    });
    return { error };
  };

  // Sign up is disabled — there is a single, fixed admin account.
  const signUp = async (_email: string, _password: string) => {
    const error = { message: "Sign up is disabled." };
    toast({
      title: "Sign up disabled",
      description: "This site has a single fixed admin account.",
      variant: "destructive",
    });
    return { error };
  };

  const signOut = async () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore storage errors */
    }
    setUser(null);
    setIsAdmin(false);
    toast({ title: "Logged out", description: "You have been logged out successfully" });
  };

  const value: AuthContextType = {
    user,
    session: null,
    isAdmin,
    signUp,
    signIn,
    signOut,
    loading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
