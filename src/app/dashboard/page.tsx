"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar, Badge, Icon, Modal, Toasts, useToasts, type IconName } from "@/components/ui";

type User = { id: string; name: string; role: "RECEPTIONIST" | "DOCTOR" };
type Person = { id: string; name: string };
type Patient = Person & { phone: string };
type Appointment = {
  id: string; startsAt: string; endsAt: string; reason: string; status: "BOOKED" | "CANCELLED";
  patient: Person; doctor: Person;
};
type View = "overview" | "appointments" | "patients";
type ModalState =
  | { type: "book"; patientId?: string }
  | { type: "patient" }
  | { type: "reschedule"; appt: Appointment }
  | { type: "cancel"; appt: Appointment }
  | null;

class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error?.message ?? "Request failed", res.status);
  return data as T;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const minutes = (a: Appointment) => Math.round((new Date(a.endsAt).getTime() - new Date(a.startsAt).getTime()) / 60000);
const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
const toIso = (local: FormDataEntryValue | null) => (local ? new Date(String(local)).toISOString() : "");

export default function Dashboard() {
  const router = useRouter();
  const { toasts, push } = useToasts();
  const [user, setUser] = useState<User | null>(null);
  const [doctors, setDoctors] = useState<Person[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [view, setView] = useState<View>("overview");
  const [filter, setFilter] = useState<"upcoming" | "all" | "cancelled">("upcoming");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<ModalState>(null);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const isReception = user?.role === "RECEPTIONIST";
  const closeModal = useCallback(() => { setModal(null); setFormError(""); }, []);
  const openModal = (m: ModalState) => { setFormError(""); setModal(m); };

  const load = useCallback(async () => {
    try {
      const me = await api<{ user: User }>("/api/auth/me");
      setUser(me.user);
      const [d, a] = await Promise.all([
        api<{ doctors: Person[] }>("/api/doctors"),
        api<{ appointments: Appointment[] }>("/api/appointments"),
      ]);
      setDoctors(d.doctors);
      setAppointments(a.appointments);
      if (me.user.role === "RECEPTIONIST") setPatients((await api<{ patients: Patient[] }>("/api/patients")).patients);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) router.push("/");
      else push("error", err instanceof Error ? err.message : "Could not load data");
    }
  }, [router, push]);

  useEffect(() => { load(); }, [load]);

  /** Runs a modal action: shows its error inside the modal, or closes and toasts on success. */
  async function act(fn: () => Promise<unknown>, success: string) {
    setBusy(true);
    setFormError("");
    try {
      await fn();
      closeModal();
      push("ok", success);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const submitPatient = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    act(() => api("/api/patients", { method: "POST", body: JSON.stringify({ name: f.get("name"), phone: f.get("phone") }) }), "Patient added");
  };

  const submitBooking = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    act(
      () => api("/api/appointments", {
        method: "POST",
        body: JSON.stringify({
          patientId: f.get("patientId"), doctorId: f.get("doctorId"), start: toIso(f.get("start")),
          durationMinutes: Number(f.get("durationMinutes")), reason: f.get("reason"),
        }),
      }),
      "Appointment booked"
    );
  };

  const submitReschedule = (e: React.FormEvent<HTMLFormElement>, id: string) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    act(() => api(`/api/appointments/${id}`, { method: "PATCH", body: JSON.stringify({ start: toIso(f.get("start")) }) }), "Appointment rescheduled");
  };

  const confirmCancel = (id: string) =>
    act(() => api(`/api/appointments/${id}`, { method: "DELETE" }), "Appointment cancelled");

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/");
  }

  const now = new Date();
  const booked = appointments.filter((a) => a.status === "BOOKED");
  const upcoming = booked.filter((a) => new Date(a.endsAt) >= now);
  const today = upcoming.filter((a) => isToday(a.startsAt));
  const cancelledCount = appointments.length - booked.length;
  const patientCount = isReception ? patients.length : new Set(appointments.map((a) => a.patient.id)).size;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return appointments
      .filter((a) => (filter === "all" ? true : filter === "cancelled" ? a.status === "CANCELLED" : a.status === "BOOKED" && new Date(a.endsAt) >= new Date()))
      .filter((a) => !q || a.patient.name.toLowerCase().includes(q) || a.doctor.name.toLowerCase().includes(q));
  }, [appointments, filter, query]);

  if (!user) return <div className="loading">Loading your schedule…</div>;

  const nav: { id: View; label: string; icon: IconName; show: boolean }[] = [
    { id: "overview", label: "Overview", icon: "grid", show: true },
    { id: "appointments", label: "Appointments", icon: "calendar", show: true },
    { id: "patients", label: "Patients", icon: "users", show: !!isReception },
  ];

  const statusBadge = (a: Appointment) =>
    a.status === "CANCELLED" ? <Badge tone="muted">Cancelled</Badge>
      : new Date(a.endsAt) < now ? <Badge tone="info">Completed</Badge>
      : <Badge tone="ok">Booked</Badge>;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark"><Icon name="calendar" size={18} /></span>ClinicFlow</div>
        <nav className="nav" aria-label="Main">
          {nav.filter((n) => n.show).map((n) => (
            <button key={n.id} type="button" aria-current={view === n.id ? "page" : undefined} onClick={() => setView(n.id)}>
              <Icon name={n.icon} />{n.label}
            </button>
          ))}
        </nav>
        <div className="userbox">
          <Avatar name={user.name} />
          <div className="who"><strong>{user.name}</strong><span>{user.role.toLowerCase()}</span></div>
          <button className="icon-btn" type="button" onClick={logout} aria-label="Sign out" title="Sign out"><Icon name="logout" /></button>
        </div>
      </aside>

      <main className="content">
        {view === "overview" && (
          <>
            <div className="page-head">
              <div>
                <h1>{isReception ? "Front desk" : `Good day, ${user.name.replace(/^dr\.?\s+/i, "")}`}</h1>
                <p>{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
              </div>
              {isReception && <button className="btn" type="button" onClick={() => openModal({ type: "book" })}><Icon name="plus" />New appointment</button>}
            </div>

            <div className="stats">
              <div className="card stat"><span className="stat-icon teal"><Icon name="clock" size={20} /></span><div><strong>{today.length}</strong><span className="label">Today</span></div></div>
              <div className="card stat"><span className="stat-icon blue"><Icon name="calendar" size={20} /></span><div><strong>{upcoming.length}</strong><span className="label">Upcoming</span></div></div>
              <div className="card stat"><span className="stat-icon green"><Icon name="users" size={20} /></span><div><strong>{patientCount}</strong><span className="label">Patients</span></div></div>
              <div className="card stat"><span className="stat-icon grey"><Icon name="ban" size={20} /></span><div><strong>{cancelledCount}</strong><span className="label">Cancelled</span></div></div>
            </div>

            <div className="two-col">
              <section className="card">
                <div className="card-head"><h2>Today&apos;s schedule</h2></div>
                {today.length === 0 ? (
                  <div className="empty"><strong>Nothing booked for today</strong>Appointments for today will appear here.</div>
                ) : (
                  <ul className="agenda">
                    {today.map((a) => (
                      <li key={a.id}>
                        <div className="time">{time(a.startsAt)}<small>{minutes(a)} min</small></div>
                        <div className="meta"><strong>{a.patient.name}</strong><span>{a.doctor.name}{a.reason ? ` · ${a.reason}` : ""}</span></div>
                        {statusBadge(a)}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section className="card">
                <div className="card-head">
                  <h2>Coming up</h2>
                  <button className="link-btn" type="button" onClick={() => setView("appointments")}>View all</button>
                </div>
                {upcoming.length === 0 ? (
                  <div className="empty"><strong>No upcoming appointments</strong>{isReception ? "Book a slot to get started." : "Your upcoming patients will appear here."}</div>
                ) : (
                  <ul className="agenda">
                    {upcoming.slice(0, 5).map((a) => (
                      <li key={a.id}>
                        <div className="time">{time(a.startsAt)}<small>{day(a.startsAt)}</small></div>
                        <div className="meta"><strong>{a.patient.name}</strong><span>{a.doctor.name}</span></div>
                        <span />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}

        {view === "appointments" && (
          <>
            <div className="page-head">
              <div><h1>Appointments</h1><p>{visible.length} shown</p></div>
              {isReception && <button className="btn" type="button" onClick={() => openModal({ type: "book" })}><Icon name="plus" />New appointment</button>}
            </div>
            <section className="card">
              <div className="card-head">
                <div className="tabs" role="group" aria-label="Filter appointments">
                  {(["upcoming", "all", "cancelled"] as const).map((f) => (
                    <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f[0].toUpperCase() + f.slice(1)}</button>
                  ))}
                </div>
                <label className="search"><Icon name="search" size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search patient or doctor" aria-label="Search appointments" /></label>
              </div>
              {visible.length === 0 ? (
                <div className="empty"><strong>No appointments found</strong>Try another filter or search term.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Patient</th><th>Doctor</th><th>Date and time</th><th>Length</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
                    <tbody>
                      {visible.map((a) => (
                        <tr key={a.id} className={a.status === "CANCELLED" ? "cancelled" : ""}>
                          <td><div className="person"><Avatar name={a.patient.name} /><div>{a.patient.name}{a.reason && <small>{a.reason}</small>}</div></div></td>
                          <td>{a.doctor.name}</td>
                          <td>{day(a.startsAt)}, {time(a.startsAt)}</td>
                          <td>{minutes(a)} min</td>
                          <td>{statusBadge(a)}</td>
                          <td>
                            {a.status === "BOOKED" && (
                              <div className="row-actions">
                                <a className="icon-btn" href={`/api/appointments/${a.id}/slip`} target="_blank" rel="noreferrer" aria-label={`Print slip for ${a.patient.name}`} title="Print slip"><Icon name="printer" /></a>
                                {isReception && (
                                  <>
                                    <button className="icon-btn" type="button" aria-label="Reschedule" title="Reschedule" onClick={() => openModal({ type: "reschedule", appt: a })}><Icon name="edit" /></button>
                                    <button className="icon-btn danger" type="button" aria-label="Cancel appointment" title="Cancel appointment" onClick={() => openModal({ type: "cancel", appt: a })}><Icon name="ban" /></button>
                                  </>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {view === "patients" && isReception && (
          <>
            <div className="page-head">
              <div><h1>Patients</h1><p>{patients.length} registered</p></div>
              <button className="btn" type="button" onClick={() => openModal({ type: "patient" })}><Icon name="plus" />Add patient</button>
            </div>
            <section className="card">
              {patients.length === 0 ? (
                <div className="empty"><strong>No patients yet</strong>Add your first patient to start booking.<br /><button className="btn" type="button" onClick={() => openModal({ type: "patient" })}><Icon name="plus" />Add patient</button></div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Name</th><th>Phone</th><th>Booked visits</th><th><span className="sr-only">Actions</span></th></tr></thead>
                    <tbody>
                      {patients.map((p) => (
                        <tr key={p.id}>
                          <td><div className="person"><Avatar name={p.name} />{p.name}</div></td>
                          <td>{p.phone}</td>
                          <td>{booked.filter((a) => a.patient.id === p.id).length}</td>
                          <td><div className="row-actions"><button className="btn btn-ghost" type="button" onClick={() => openModal({ type: "book", patientId: p.id })}>Book visit</button></div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {modal?.type === "patient" && (
        <Modal title="Add patient" onClose={closeModal}>
          <form onSubmit={submitPatient}>
            {formError && <div className="form-error" role="alert"><Icon name="alert" size={16} /><span>{formError}</span></div>}
            <label className="field"><span>Full name</span><input name="name" required /></label>
            <label className="field"><span>Phone</span><input name="phone" placeholder="+255 700 000 000" required /></label>
            <div className="modal-actions">
              <button className="btn btn-ghost" type="button" onClick={closeModal}>Cancel</button>
              <button className="btn" type="submit" disabled={busy}>Add patient</button>
            </div>
          </form>
        </Modal>
      )}

      {modal?.type === "book" && (
        <Modal title="New appointment" onClose={closeModal}>
          <form onSubmit={submitBooking}>
            {formError && <div className="form-error" role="alert"><Icon name="alert" size={16} /><span>{formError}</span></div>}
            <label className="field">
              <span>Patient</span>
              <select name="patientId" required defaultValue={modal.patientId ?? ""}>
                <option value="" disabled>Choose a patient</option>
                {patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Doctor</span>
              <select name="doctorId" required defaultValue="">
                <option value="" disabled>Choose a doctor</option>
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
            <div className="row2">
              <label className="field"><span>Start</span><input name="start" type="datetime-local" step={1800} required /></label>
              <label className="field">
                <span>Length</span>
                <select name="durationMinutes" defaultValue="30">
                  <option value="30">30 minutes</option><option value="60">60 minutes</option><option value="90">90 minutes</option>
                </select>
              </label>
            </div>
            <label className="field"><span>Reason (optional)</span><input name="reason" maxLength={200} /></label>
            <div className="modal-actions">
              <button className="btn btn-ghost" type="button" onClick={closeModal}>Cancel</button>
              <button className="btn" type="submit" disabled={busy}>Book appointment</button>
            </div>
          </form>
        </Modal>
      )}

      {modal?.type === "reschedule" && (
        <Modal title="Reschedule appointment" onClose={closeModal}>
          <form onSubmit={(e) => submitReschedule(e, modal.appt.id)}>
            <p className="lead">{modal.appt.patient.name} with {modal.appt.doctor.name}, currently {day(modal.appt.startsAt)} at {time(modal.appt.startsAt)}.</p>
            {formError && <div className="form-error" role="alert"><Icon name="alert" size={16} /><span>{formError}</span></div>}
            <label className="field"><span>New start</span><input name="start" type="datetime-local" step={1800} required /></label>
            <div className="modal-actions">
              <button className="btn btn-ghost" type="button" onClick={closeModal}>Keep current time</button>
              <button className="btn" type="submit" disabled={busy}>Reschedule</button>
            </div>
          </form>
        </Modal>
      )}

      {modal?.type === "cancel" && (
        <Modal title="Cancel appointment?" onClose={closeModal}>
          <p className="lead">{modal.appt.patient.name} with {modal.appt.doctor.name} on {day(modal.appt.startsAt)} at {time(modal.appt.startsAt)} will be released for other patients.</p>
          {formError && <div className="form-error" role="alert"><Icon name="alert" size={16} /><span>{formError}</span></div>}
          <div className="modal-actions">
            <button className="btn btn-ghost" type="button" onClick={closeModal}>Keep appointment</button>
            <button className="btn btn-danger" type="button" disabled={busy} onClick={() => confirmCancel(modal.appt.id)}>Cancel appointment</button>
          </div>
        </Modal>
      )}

      <Toasts toasts={toasts} />
    </div>
  );
}
