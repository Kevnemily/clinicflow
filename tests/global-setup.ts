import { execSync } from "node:child_process";
import { testDatabaseUrl } from "./env";

/** Resets the schema on the Neon TEST branch before the suite runs. */
export default function setup() {
  const url = testDatabaseUrl();
  execSync("npx prisma db push --force-reset --skip-generate --accept-data-loss", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
  });
}
