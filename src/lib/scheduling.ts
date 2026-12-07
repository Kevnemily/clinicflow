/**
 * NEW COMPONENT: Scheduling Engine
 * Pure business rules for appointment slots. It has no dependency on Next.js,
 * Prisma or any other reused component: storage is reached through the
 * SlotRepository interface, which makes the engine easy to test and replace.
 */
import { SlotConflictError, ValidationError } from "./errors";

export const WORK_START_HOUR = 8;
export const WORK_END_HOUR = 17;
export const SLOT_MINUTES = 30;
export const MAX_MINUTES = 120;

export interface BookedSlot {
  id: string;
  startsAt: Date;
  endsAt: Date;
}

/** Interface ISlotRepository: the engine's required interface. */
export interface SlotRepository {
  findOverlapping(doctorId: string, startsAt: Date, endsAt: Date, excludeId?: string): Promise<BookedSlot[]>;
}

const offsetHours = () => Number(process.env.CLINIC_UTC_OFFSET_HOURS ?? 3);

function clinicLocal(d: Date) {
  const shifted = new Date(d.getTime() + offsetHours() * 3_600_000);
  return {
    day: Math.floor(shifted.getTime() / 86_400_000),
    minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

/** Two half-open intervals [aStart, aEnd) and [bStart, bEnd) overlap. */
export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function validateSlot(startsAt: Date, endsAt: Date, now: Date = new Date()): void {
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
    throw new ValidationError("The appointment must end after it starts");
  }
  if (startsAt < now) throw new ValidationError("Choose a time in the future");

  const minutes = (endsAt.getTime() - startsAt.getTime()) / 60_000;
  if (minutes % SLOT_MINUTES !== 0 || minutes > MAX_MINUTES) {
    throw new ValidationError(`Appointments last ${SLOT_MINUTES} to ${MAX_MINUTES} minutes, in ${SLOT_MINUTES}-minute steps`);
  }

  const s = clinicLocal(startsAt);
  const e = clinicLocal(endsAt);
  if (s.day !== e.day || s.minutes % SLOT_MINUTES !== 0) {
    throw new ValidationError(`Appointments start on the hour or half hour and finish the same day`);
  }
  if (s.minutes < WORK_START_HOUR * 60 || e.minutes > WORK_END_HOUR * 60) {
    throw new ValidationError(`The clinic takes appointments from ${WORK_START_HOUR}:00 to ${WORK_END_HOUR}:00`);
  }
}

export async function findConflicts(
  repo: SlotRepository,
  doctorId: string,
  startsAt: Date,
  endsAt: Date,
  excludeId?: string
): Promise<BookedSlot[]> {
  const candidates = await repo.findOverlapping(doctorId, startsAt, endsAt, excludeId);
  // Re-check here so correctness does not depend on how the repository filters.
  return candidates.filter((c) => c.id !== excludeId && overlaps(startsAt, endsAt, c.startsAt, c.endsAt));
}

export async function assertSlotFree(
  repo: SlotRepository,
  doctorId: string,
  startsAt: Date,
  endsAt: Date,
  excludeId?: string
): Promise<void> {
  const conflicts = await findConflicts(repo, doctorId, startsAt, endsAt, excludeId);
  if (conflicts.length > 0) throw new SlotConflictError();
}
