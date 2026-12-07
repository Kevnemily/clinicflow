import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { requireActor } from "@/lib/session";

export const dynamic = "force-dynamic";

export const GET = route(async () => NextResponse.json({ user: requireActor() }));
