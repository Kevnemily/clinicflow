import { loadEnv } from "vite";

/** Returns the test database URL, refusing to run against the real database. */
export function testDatabaseUrl(): string {
  const fromFiles = loadEnv("test", process.cwd(), "");
  const url = process.env.TEST_DATABASE_URL ?? fromFiles.TEST_DATABASE_URL;
  const dev = process.env.DATABASE_URL ?? fromFiles.DATABASE_URL;
  if (!url) {
    throw new Error("Set TEST_DATABASE_URL in .env to a separate Neon branch. The tests delete all rows.");
  }
  if (url === dev) {
    throw new Error("TEST_DATABASE_URL must be different from DATABASE_URL: the tests delete all rows.");
  }
  return url;
}
