/** Signed-cookie sessions using Node's built-in crypto, plus role checks. */
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { AuthError, ForbiddenError } from "./errors";
import type { Actor, Role } from "./services";

const COOKIE = "clinic_session";
const MAX_AGE_SECONDS = 8 * 3600;

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET is missing or too short. Set it in .env");
  return s;
}

const sign = (payload: string) => crypto.createHmac("sha256", secret()).update(payload).digest("base64url");

export function createSessionToken(actor: Actor): string {
  const payload = Buffer.from(JSON.stringify({ ...actor, exp: Date.now() + MAX_AGE_SECONDS * 1000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readSessionToken(token: string | undefined): Actor | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (typeof data.exp !== "number" || data.exp < Date.now()) return null;
    return { id: data.id, name: data.name, role: data.role };
  } catch {
    return null;
  }
}

export function setSessionCookie(actor: Actor) {
  cookies().set(COOKIE, createSessionToken(actor), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie() {
  cookies().delete(COOKIE);
}

export function requireActor(roles?: Role[]): Actor {
  const actor = readSessionToken(cookies().get(COOKIE)?.value);
  if (!actor) throw new AuthError();
  if (roles && !roles.includes(actor.role)) throw new ForbiddenError();
  return actor;
}
