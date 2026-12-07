import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { clearSessionCookie } from "@/lib/session";

export const POST = route(async () => {
  clearSessionCookie();
  return NextResponse.json({ ok: true });
});
