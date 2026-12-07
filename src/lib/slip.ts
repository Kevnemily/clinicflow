/**
 * Interface IDocument.generateSlip over the reused pdf-lib component.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface SlipData {
  appointmentId: string;
  patientName: string;
  doctorName: string;
  startsAt: Date;
  endsAt: Date;
  reason: string;
}

export type SlipGenerator = (data: SlipData) => Promise<Uint8Array>;

const fmt = (d: Date) =>
  d.toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam", dateStyle: "full", timeStyle: "short" });

export const generateSlip: SlipGenerator = async (data) => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([420, 300]);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const ink = rgb(0.06, 0.15, 0.17);

  page.drawText("Appointment slip", { x: 30, y: 255, size: 20, font: bold, color: ink });
  page.drawLine({ start: { x: 30, y: 245 }, end: { x: 390, y: 245 }, thickness: 1, color: rgb(0.05, 0.49, 0.48) });

  const rows: [string, string][] = [
    ["Patient", data.patientName],
    ["Doctor", data.doctorName],
    ["Starts", fmt(data.startsAt)],
    ["Ends", fmt(data.endsAt)],
    ["Reason", data.reason || "Not given"],
    ["Reference", data.appointmentId],
  ];
  rows.forEach(([label, value], i) => {
    const y = 215 - i * 28;
    page.drawText(label, { x: 30, y, size: 10, font: bold, color: ink });
    page.drawText(value.slice(0, 55), { x: 110, y, size: 10, font: regular, color: ink });
  });
  page.drawText("Please arrive 10 minutes early and bring this slip.", {
    x: 30, y: 25, size: 9, font: regular, color: rgb(0.35, 0.4, 0.42),
  });

  return pdf.save();
};
