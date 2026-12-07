/**
 * NEW COMPONENT: Error Handling Layer
 * Custom error types plus helpers that translate failures from reused
 * components (Prisma, bcryptjs, pdf-lib, Zod) into consistent JSON errors.
 */
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public component?: string,
    public details?: unknown
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 400, "VALIDATION_ERROR", "zod", details);
  }
}
export class AuthError extends AppError {
  constructor(message = "You need to sign in") {
    super(message, 401, "UNAUTHENTICATED");
  }
}
export class ForbiddenError extends AppError {
  constructor(message = "Your role cannot do this") {
    super(message, 403, "FORBIDDEN");
  }
}
export class NotFoundError extends AppError {
  constructor(message: string) {
    super(message, 404, "NOT_FOUND");
  }
}
export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409, "CONFLICT");
  }
}
export class SlotConflictError extends AppError {
  constructor(message = "This doctor already has an appointment in that time slot") {
    super(message, 409, "SLOT_CONFLICT", "scheduling-engine");
  }
}
export class ComponentFailureError extends AppError {
  constructor(component: string, cause?: unknown) {
    super(
      `The ${component} component failed. Try again, and contact support if it continues.`,
      502,
      "COMPONENT_FAILURE",
      component
    );
    if (cause instanceof Error) this.cause = cause;
  }
}

export function zodToValidationError(err: ZodError): ValidationError {
  const message = err.issues
    .map((i) => `${i.path.join(".") || "input"}: ${i.message}`)
    .join("; ");
  return new ValidationError(message, err.flatten().fieldErrors);
}

/**
 * Runs a call into a reused component. Our own AppErrors pass through;
 * anything else becomes a ComponentFailureError naming the component.
 */
export async function guard<T>(component: string, fn: () => Promise<T> | T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err instanceof ZodError) throw zodToValidationError(err);
    console.error(`[${component}]`, err);
    throw new ComponentFailureError(component, err);
  }
}

export function toErrorResponse(err: unknown): { status: number; body: unknown } {
  if (err instanceof ZodError) err = zodToValidationError(err);
  if (err instanceof AppError) {
    return {
      status: err.status,
      body: { error: { code: err.code, message: err.message, component: err.component, details: err.details } },
    };
  }
  console.error("[unhandled]", err);
  return {
    status: 500,
    body: { error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side" } },
  };
}
