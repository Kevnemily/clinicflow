import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { getSlipPdf } from "@/lib/services";
import { requireActor } from "@/lib/session";

export const dynamic = "force-dynamic";

export const GET = route(async (_req: Request, { params }: { params: { id: string } }) => {
  requireActor();
  const bytes = await getSlipPdf(params.id);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="appointment-${params.id}.pdf"`,
    },
  });
});
