/** Reused component: Zod. Schemas define the validated shape of every API input. */
import { z } from "zod";
import { zodToValidationError } from "./errors";

export const Roles = ["RECEPTIONIST", "DOCTOR"] as const;

export const RegisterSchema = z.object({
  name: z.string().trim().min(2, "Name must have at least 2 characters").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(8, "Password must have at least 8 characters").max(72),
  role: z.enum(Roles),
});

export const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export const PatientSchema = z.object({
  name: z.string().trim().min(2, "Patient name must have at least 2 characters").max(80),
  phone: z.string().trim().regex(/^\+?[0-9 ]{7,15}$/, "Phone must be 7 to 15 digits"),
});

export const BookSchema = z.object({
  patientId: z.string().min(1, "Choose a patient"),
  doctorId: z.string().min(1, "Choose a doctor"),
  start: z.string().datetime({ offset: true, message: "Start must be a valid date and time" }),
  durationMinutes: z.number().int().min(30).max(120).default(30),
  reason: z.string().trim().max(200).default(""),
});

export const RescheduleSchema = z.object({
  start: z.string().datetime({ offset: true, message: "Start must be a valid date and time" }),
  durationMinutes: z.number().int().min(30).max(120).optional(),
});

export function parseInput<T extends z.ZodTypeAny>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw zodToValidationError(result.error);
  return result.data;
}
