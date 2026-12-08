// @ts-ignore dotenv/config is loaded at runtime.
import 'dotenv/config'
export default {
  schema: 'prisma/schema.prisma',
  migrations: {
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: (globalThis as typeof globalThis & { process: { env: Record<string, string | undefined> } }).process.env.DIRECT_URL!,
  },
}