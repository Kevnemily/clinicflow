import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { listDoctors } from "@/lib/services";
import { requireActor } from "@/lib/session";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  requireActor();
  return NextResponse.json({ doctors: await listDoctors() });
});
