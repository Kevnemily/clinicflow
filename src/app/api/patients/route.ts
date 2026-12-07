import { NextResponse } from "next/server";
import { route, readJson } from "@/lib/api";
import { createPatient, listPatients } from "@/lib/services";
import { requireActor } from "@/lib/session";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  requireActor(["RECEPTIONIST"]);
  return NextResponse.json({ patients: await listPatients() });
});

export const POST = route(async (req: Request) => {
  requireActor(["RECEPTIONIST"]);
  const patient = await createPatient(await readJson(req));
  return NextResponse.json({ patient }, { status: 201 });
});
