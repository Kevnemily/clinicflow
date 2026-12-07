# Reused components (fill in exact versions from `npm ls <package>`)

| Component | Source (registry / repo) | Functionality | Language / platform | License | Version |
|---|---|---|---|---|---|
| Next.js | https://www.npmjs.com/package/next , https://github.com/vercel/next.js | Web framework, UI and API routes | TypeScript / Node.js | MIT | ____ |
| Prisma (`prisma`, `@prisma/client`) | https://www.npmjs.com/package/@prisma/client , https://github.com/prisma/prisma | ORM and database access | TypeScript / Node.js | Apache-2.0 | ____ |
| Neon (managed PostgreSQL) | https://neon.tech , https://github.com/neondatabase/neon | Serverless PostgreSQL database the app stores data in, reached through Prisma over the PostgreSQL protocol | PostgreSQL (hosted service) | Apache-2.0 for the open-source Neon code; the hosted service is under Neon's terms of service | n/a (managed) |
| bcryptjs | https://www.npmjs.com/package/bcryptjs , https://github.com/dcodeIO/bcrypt.js | Password hashing | JavaScript / Node.js | MIT (check the repo's LICENSE) | ____ |
| pdf-lib | https://www.npmjs.com/package/pdf-lib , https://github.com/Hopding/pdf-lib | PDF generation | TypeScript / Node.js | MIT | ____ |
| Zod | https://www.npmjs.com/package/zod , https://github.com/colinhacks/zod | Schema validation | TypeScript / Node.js | MIT | ____ |
| Vitest (test tooling) | https://www.npmjs.com/package/vitest | Test runner | TypeScript / Node.js | MIT | ____ |

Licenses above are from memory: confirm each on its npm page before submitting.
Get versions with: `npm ls next @prisma/client bcryptjs pdf-lib zod vitest`

# New (original) components

| Component | Files | Responsibility |
|---|---|---|
| Scheduling Engine | `src/lib/scheduling.ts` | Slot rules, working hours, conflict detection behind `ISlotRepository` |
| Error Handling Layer | `src/lib/errors.ts`, `src/lib/api.ts` | Custom errors, `guard()` wrapper, JSON error mapping |
| Application Services | `src/lib/services.ts` | Integrates all components into business operations |
