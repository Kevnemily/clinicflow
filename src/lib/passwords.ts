/**
 * Interface IAuth over the reused bcryptjs component.
 * The rest of the app depends on these two functions, not on bcryptjs,
 * so the hashing library can be swapped without touching other code.
 */
import bcrypt from "bcryptjs";

const COST = 10;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
