# ClinicFlow: Clinic Appointment System (CBSE assignment)

Next.js app built by integrating existing components (Prisma, bcryptjs, pdf-lib, Zod) on a
Neon PostgreSQL database, plus three original components (Scheduling Engine, Error Handling
Layer, Application Services).

## 1. Set up Neon (5 minutes)

1. Create a free project at https://console.neon.tech.
2. Click **Connect**. Copy the **pooled** connection string (host contains `-pooler`) and the **direct** (non-pooled) string.
3. Create a second branch (**Branches > Create branch**, name it `test`) and copy its direct connection string. The tests wipe all rows, so they must never run against your main branch.
4. Screenshot the Neon dashboard and connection page: this is good installation evidence for Task 4.

## 2. Run it

```bash
npm install                       # also runs `prisma generate`
cp .env.example .env              # paste the three Neon strings, set AUTH_SECRET
npx prisma db push                # creates the tables in Neon
npm run db:seed                   # demo users, password for all: Password123!
npm run dev                       # http://localhost:3000
npm test                          # runs against the Neon TEST branch
```

Requires Node.js 18.18 or newer.

If Prisma complains about `channel_binding`, delete `&channel_binding=require` from the
connection strings. The first request after Neon has been idle can take a second or two while
the database wakes up.

Demo accounts: `reception@clinic.test` (receptionist), `amina@clinic.test` and `peter@clinic.test` (doctors).
Receptionists add patients and book, reschedule and cancel appointments. Doctors see only their own schedule.
Both can print a PDF slip.

## Layout

```
prisma/schema.prisma       data model (PostgreSQL on Neon)
src/lib/validation.ts      Zod schemas              [reused: Zod]
src/lib/passwords.ts       IAuth over bcryptjs      [reused: bcryptjs]
src/lib/db.ts              Prisma client            [reused: Prisma]
src/lib/slip.ts            IDocument over pdf-lib   [reused: pdf-lib]
src/lib/scheduling.ts      Scheduling Engine        [NEW]
src/lib/errors.ts          Error Handling Layer     [NEW]
src/lib/services.ts        integration layer        [NEW]
src/lib/session.ts         signed-cookie sessions (Node crypto) + role checks
src/app/api/**             REST endpoints (thin handlers)
src/app/**, src/components UI (app shell, modals, toasts)
tests/                     TC1-TC6 integration tests + engine unit tests
docs/component-diagram.puml  UML component diagram (render at plantuml.com or in VS Code)
COMPONENTS.md              reused component list (fill in versions)
```

## API

| Method and path | Role | Purpose |
|---|---|---|
| POST `/api/auth/register`, `/login`, `/logout` | any | Accounts and session |
| GET `/api/auth/me` | signed in | Current user |
| GET, POST `/api/patients` | receptionist | List and add patients |
| GET `/api/doctors` | signed in | List doctors |
| GET, POST `/api/appointments` | GET any, POST receptionist | List and book |
| PATCH, DELETE `/api/appointments/:id` | receptionist | Reschedule and cancel |
| GET `/api/appointments/:id/slip` | signed in | PDF slip |

Errors always look like `{ "error": { "code", "message", "component?" } }`:
400 validation, 401 not signed in, 403 wrong role, 409 slot conflict, 502 a component failed.

## Demo script for failure handling (Task 5.iii)

1. Book Dr. Amina at a time, then book the same slot again: "already has an appointment" appears in the dialog (409).
2. Enter a start time outside 08:00 to 17:00: validation message (400).
3. In `src/lib/slip.ts` add `throw new Error("test")` at the top of `generateSlip`, click Print slip: the API returns a 502 naming `pdf-lib`, and the rest of the app keeps working. Remove the line afterwards.
4. Change the password inside `DATABASE_URL` in `.env`, restart the dev server and reload the dashboard: the database failure comes back as a 502 toast, not a crash. Restore the URL afterwards.

## Notes and known simplifications (mention these in the report)

- Double-booking protection: each booking runs in a transaction that takes a PostgreSQL advisory lock per doctor, so two simultaneous bookings cannot both pass the overlap check.
- Registration lets anyone pick the doctor role so the demo works without an admin. A real deployment would restrict this.
- Clinic hours use the `CLINIC_UTC_OFFSET_HOURS` setting (default 3, East Africa Time).
