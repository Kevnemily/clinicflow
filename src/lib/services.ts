/**
 * NEW COMPONENT: Application services (the integration layer).
 * This is where the reused components meet:
 *   Zod (validate) -> Scheduling Engine (rules) -> Prisma (store, PostgreSQL on Neon)
 *   bcryptjs (passwords) and pdf-lib (slips) are called through guard().
 * Route handlers stay thin and tests call these functions directly.
 */
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "./db";
import { hashPassword, verifyPassword } from "./passwords";
import {
  BookSchema, LoginSchema, PatientSchema, RegisterSchema, RescheduleSchema, parseInput,
} from "./validation";
import { assertSlotFree, validateSlot, type SlotRepository } from "./scheduling";
import { generateSlip, type SlipGenerator } from "./slip";
import { AuthError, ConflictError, NotFoundError, guard } from "./errors";

export type Role = "RECEPTIONIST" | "DOCTOR";
export type Actor = { id: string; name: string; role: Role };

const toActor = (u: { id: string; name: string; role: string }): Actor => ({
  id: u.id, name: u.name, role: u.role as Role,
});

/** Adapts Prisma to the Scheduling Engine's ISlotRepository interface. */
function repoFor(db: Prisma.TransactionClient): SlotRepository {
  return {
    async findOverlapping(doctorId, startsAt, endsAt, excludeId) {
      return db.appointment.findMany({
        where: {
          doctorId,
          status: "BOOKED",
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
        select: { id: true, startsAt: true, endsAt: true },
      });
    },
  };
}

/** Neon can take a moment to wake from idle, so give transactions extra time. */
const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

/**
 * Serialises bookings per doctor for the length of one transaction, so two
 * receptionists cannot both pass the overlap check and double-book (PostgreSQL advisory lock).
 */
async function lockDoctor(tx: Prisma.TransactionClient, doctorId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctorId}::text))`;
}

const appointmentInclude = {
  patient: { select: { id: true, name: true } },
  doctor: { select: { id: true, name: true } },
} as const;

// ---------- accounts ----------

export async function registerUser(input: unknown): Promise<Actor> {
  const data = parseInput(RegisterSchema, input);
  const existing = await guard("database", () => prisma.user.findUnique({ where: { email: data.email } }));
  if (existing) throw new ConflictError("An account with this email already exists");
  const passwordHash = await guard("bcryptjs", () => hashPassword(data.password));
  const user = await guard("database", () =>
    prisma.user.create({ data: { name: data.name, email: data.email, passwordHash, role: data.role } })
  );
  return toActor(user);
}

export async function loginUser(input: unknown): Promise<Actor> {
  const data = parseInput(LoginSchema, input);
  const user = await guard("database", () => prisma.user.findUnique({ where: { email: data.email } }));
  const ok = user ? await guard("bcryptjs", () => verifyPassword(data.password, user.passwordHash)) : false;
  if (!user || !ok) throw new AuthError("Incorrect email or password");
  return toActor(user);
}

export const listDoctors = () =>
  guard("database", () =>
    prisma.user.findMany({ where: { role: "DOCTOR" }, select: { id: true, name: true }, orderBy: { name: "asc" } })
  );

// ---------- patients ----------

export async function createPatient(input: unknown) {
  const data = parseInput(PatientSchema, input);
  return guard("database", () => prisma.patient.create({ data }));
}

export const listPatients = () =>
  guard("database", () => prisma.patient.findMany({ orderBy: { name: "asc" } }));

// ---------- appointments ----------

export async function bookAppointment(input: unknown) {
  const data = parseInput(BookSchema, input);
  const startsAt = new Date(data.start);
  const endsAt = new Date(startsAt.getTime() + data.durationMinutes * 60_000);
  validateSlot(startsAt, endsAt);

  return guard("database", () =>
    prisma.$transaction(async (tx) => {
      if (!(await tx.patient.findUnique({ where: { id: data.patientId } }))) throw new NotFoundError("Patient not found");
      if (!(await tx.user.findFirst({ where: { id: data.doctorId, role: "DOCTOR" } }))) throw new NotFoundError("Doctor not found");
      await lockDoctor(tx, data.doctorId);
      await assertSlotFree(repoFor(tx), data.doctorId, startsAt, endsAt);
      return tx.appointment.create({
        data: { patientId: data.patientId, doctorId: data.doctorId, startsAt, endsAt, reason: data.reason },
        include: appointmentInclude,
      });
    }, TX_OPTIONS)
  );
}

export async function rescheduleAppointment(id: string, input: unknown) {
  const data = parseInput(RescheduleSchema, input);
  return guard("database", () =>
    prisma.$transaction(async (tx) => {
      const current = await tx.appointment.findUnique({ where: { id } });
      if (!current || current.status !== "BOOKED") throw new NotFoundError("Booked appointment not found");
      const minutes = data.durationMinutes ?? (current.endsAt.getTime() - current.startsAt.getTime()) / 60_000;
      const startsAt = new Date(data.start);
      const endsAt = new Date(startsAt.getTime() + minutes * 60_000);
      validateSlot(startsAt, endsAt);
      await lockDoctor(tx, current.doctorId);
      await assertSlotFree(repoFor(tx), current.doctorId, startsAt, endsAt, id);
      return tx.appointment.update({ where: { id }, data: { startsAt, endsAt }, include: appointmentInclude });
    }, TX_OPTIONS)
  );
}

export async function cancelAppointment(id: string) {
  return guard("database", async () => {
    const current = await prisma.appointment.findUnique({ where: { id } });
    if (!current) throw new NotFoundError("Appointment not found");
    return prisma.appointment.update({ where: { id }, data: { status: "CANCELLED" }, include: appointmentInclude });
  });
}

export async function listAppointments(actor: Actor) {
  return guard("database", () =>
    prisma.appointment.findMany({
      where: actor.role === "DOCTOR" ? { doctorId: actor.id } : {},
      include: appointmentInclude,
      orderBy: { startsAt: "asc" },
    })
  );
}

/** The generator is injectable so tests can simulate a failing PDF component. */
export async function getSlipPdf(id: string, generator: SlipGenerator = generateSlip): Promise<Uint8Array> {
  const appt = await guard("database", () =>
    prisma.appointment.findUnique({ where: { id }, include: appointmentInclude })
  );
  if (!appt) throw new NotFoundError("Appointment not found");
  if (appt.status !== "BOOKED") throw new ConflictError("Cancelled appointments have no slip");
  return guard("pdf-lib", () =>
    generator({
      appointmentId: appt.id,
      patientName: appt.patient.name,
      doctorName: appt.doctor.name,
      startsAt: appt.startsAt,
      endsAt: appt.endsAt,
      reason: appt.reason,
    })
  );
}
