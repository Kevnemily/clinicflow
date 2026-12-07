import { NextResponse } from "next/server";
import { route, readJson } from "@/lib/api";
import { bookAppointment, listAppointments } from "@/lib/services";
import { requireActor } from "@/lib/session";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const actor = requireActor();
  return NextResponse.json({ appointments: await listAppointments(actor) });
});

export const POST = route(async (req: Request) => {
  requireActor(["RECEPTIONIST"]);
  const appointment = await bookAppointment(await readJson(req));
  return NextResponse.json({ appointment }, { status: 201 });
});
