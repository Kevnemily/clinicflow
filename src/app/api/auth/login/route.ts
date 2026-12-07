import { NextResponse } from "next/server";
import { route, readJson } from "@/lib/api";
import { loginUser } from "@/lib/services";
import { setSessionCookie } from "@/lib/session";

export const POST = route(async (req: Request) => {
  const actor = await loginUser(await readJson(req));
  setSessionCookie(actor);
  return NextResponse.json({ user: actor });
});
