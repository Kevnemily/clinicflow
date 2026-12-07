/** Route helpers: one place that turns thrown errors into JSON responses. */
import { NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "./errors";

export function route<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (err) {
      const { status, body } = toErrorResponse(err);
      return NextResponse.json(body, { status });
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ValidationError("The request body must be valid JSON");
  }
}
