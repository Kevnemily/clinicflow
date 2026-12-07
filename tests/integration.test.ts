/**
 * Integration tests: verify the reused components work together through the
 * application services, against a real SQLite database.
 *   TC1 Zod + bcryptjs + Prisma        TC2 Scheduling Engine + Prisma + pdf-lib
 *   TC3 Scheduling Engine + Prisma     TC4 Zod validation
 *   TC5 pdf-lib failure handling       TC6 database failure handling
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import {
  bookAppointment, createPatient, getSlipPdf, loginUser, registerUser,
} from "@/lib/services";
import { AuthError, ComponentFailureError, SlotConflictError, ValidationError, guard, toErrorResponse } from "@/lib/errors";
import { slotAt } from "./helpers";

beforeEach(async () => {
  await prisma.appointment.deleteMany();
  await prisma.patient.deleteMany();
  await prisma.user.deleteMany();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(() => prisma.$disconnect());

async function setup() {
  const doctor = await registerUser({ name: "Dr. Test", email: "doc@clinic.test", password: "Password123!", role: "DOCTOR" });
  const doctor2 = await registerUser({ name: "Dr. Other", email: "doc2@clinic.test", password: "Password123!", role: "DOCTOR" });
  const patient = await createPatient({ name: "Neema Joseph", phone: "+255700111222" });
  return { doctor, doctor2, patient };
}
const book = (patientId: string, doctorId: string, start: Date, durationMinutes = 30) =>
  bookAppointment({ patientId, doctorId, start: start.toISOString(), durationMinutes, reason: "Check-up" });

describe("integration of reused components", () => {
  it("TC1: register then log in (Zod + bcryptjs + Prisma)", async () => {
    const created = await registerUser({ name: "Rita Desk", email: "Rita@Clinic.test", password: "Password123!", role: "RECEPTIONIST" });
    const stored = await prisma.user.findUnique({ where: { id: created.id } });
    expect(stored?.email).toBe("rita@clinic.test"); // Zod normalised the email
    expect(stored?.passwordHash).not.toBe("Password123!");
    expect(stored?.passwordHash.startsWith("$2")).toBe(true); // bcrypt hash

    const session = await loginUser({ email: "rita@clinic.test", password: "Password123!" });
    expect(session.id).toBe(created.id);
    await expect(loginUser({ email: "rita@clinic.test", password: "wrong-password" })).rejects.toBeInstanceOf(AuthError);
  });

  it("TC2: book an appointment then generate its PDF slip (Scheduling Engine + Prisma + pdf-lib)", async () => {
    const { doctor, patient } = await setup();
    const appt = await book(patient.id, doctor.id, slotAt(2, 10));
    const pdf = await getSlipPdf(appt.id);
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(500);
  });

  it("TC3: overlapping slot for the same doctor raises SlotConflictError", async () => {
    const { doctor, doctor2, patient } = await setup();
    await book(patient.id, doctor.id, slotAt(2, 10), 60);
    await expect(book(patient.id, doctor.id, slotAt(2, 10, 30))).rejects.toBeInstanceOf(SlotConflictError);
    await expect(book(patient.id, doctor2.id, slotAt(2, 10, 30))).resolves.toBeTruthy(); // other doctor is free
    await expect(book(patient.id, doctor.id, slotAt(2, 11))).resolves.toBeTruthy(); // back-to-back is allowed
  });

  it("TC4: invalid input is rejected by Zod / the engine with ValidationError", async () => {
    const { doctor, patient } = await setup();
    await expect(registerUser({ name: "A", email: "not-an-email", password: "short", role: "ADMIN" })).rejects.toBeInstanceOf(ValidationError);
    await expect(bookAppointment({ patientId: patient.id, doctorId: doctor.id, start: "tomorrow morning" })).rejects.toBeInstanceOf(ValidationError);
    await expect(book(patient.id, doctor.id, slotAt(2, 22))).rejects.toBeInstanceOf(ValidationError); // outside hours
    expect(await prisma.appointment.count()).toBe(0);
  });

  it("TC5: a failing PDF component returns a controlled 502 error, not a crash", async () => {
    const { doctor, patient } = await setup();
    const appt = await book(patient.id, doctor.id, slotAt(2, 14));
    const broken = async () => { throw new Error("pdf engine exploded"); };
    const err = await getSlipPdf(appt.id, broken).catch((e) => e);
    expect(err).toBeInstanceOf(ComponentFailureError);
    const { status, body } = toErrorResponse(err);
    expect(status).toBe(502);
    expect(body).toMatchObject({ error: { code: "COMPONENT_FAILURE", component: "pdf-lib" } });
    // The rest of the system still works after the failure
    expect(await prisma.appointment.count()).toBe(1);
  });

  it("TC6: a failing database call is wrapped by the error layer", async () => {
    const err = await guard("database", async () => { throw new Error("SQLITE_BUSY"); }).catch((e) => e);
    expect(err).toBeInstanceOf(ComponentFailureError);
    expect(toErrorResponse(err).status).toBe(502);
  });
});
