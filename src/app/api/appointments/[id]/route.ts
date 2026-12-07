import { NextResponse } from "next/server";
import { route, readJson } from "@/lib/api";
import { cancelAppointment, rescheduleAppointment } from "@/lib/services";
import { requireActor } from "@/lib/session";

type Ctx = { params: { id: string } };

export const PATCH = route(async (req: Request, { params }: Ctx) => {
  requireActor(["RECEPTIONIST"]);
  return NextResponse.json({ appointment: await rescheduleAppointment(params.id, await readJson(req)) });
});

export const DELETE = route(async (_req: Request, { params }: Ctx) => {
  requireActor(["RECEPTIONIST"]);
  return NextResponse.json({ appointment: await cancelAppointment(params.id) });
});
