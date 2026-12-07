"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const body: Record<string, string> = { email: String(form.get("email")), password: String(form.get("password")) };
    if (mode === "register") {
      body.name = String(form.get("name"));
      body.role = String(form.get("role"));
    }
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error?.message ?? "Request failed");
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <div className="brand"><span className="brand-mark"><Icon name="calendar" size={18} /></span>ClinicFlow</div>
        <div>
          <h2>Appointments without the paper trail.</h2>
          <ul>
            <li><Icon name="check" /> Double-bookings are blocked before they happen</li>
            <li><Icon name="check" /> Print an appointment slip in one click</li>
            <li><Icon name="check" /> Doctors see only their own day</li>
          </ul>
        </div>
        <small style={{ color: "#7f97aa" }}>Component-Based Software Engineering project</small>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
          <p className="sub">{mode === "login" ? "Sign in to manage the clinic schedule." : "Set up staff access in a minute."}</p>

          {error && <div className="form-error" role="alert"><Icon name="alert" size={16} /><span>{error}</span></div>}

          <form onSubmit={submit}>
            {mode === "register" && (
              <>
                <label className="field"><span>Full name</span><input name="name" required autoComplete="name" /></label>
                <label className="field">
                  <span>Role</span>
                  <select name="role" defaultValue="RECEPTIONIST">
                    <option value="RECEPTIONIST">Receptionist</option>
                    <option value="DOCTOR">Doctor</option>
                  </select>
                </label>
              </>
            )}
            <label className="field"><span>Email</span><input name="email" type="email" required autoComplete="email" /></label>
            <label className="field">
              <span>Password</span>
              <input name="password" type="password" required minLength={mode === "register" ? 8 : undefined} autoComplete={mode === "login" ? "current-password" : "new-password"} />
            </label>
            <button className="btn" type="submit" disabled={busy}>
              {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
            </button>
          </form>

          <p className="auth-switch">
            {mode === "login" ? "New to ClinicFlow? " : "Already have an account? "}
            <button className="link-btn" type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
              {mode === "login" ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}
