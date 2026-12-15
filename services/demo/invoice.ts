import type { Booking } from "@/features/bookings/types";
import { invalid } from "./errors";

const currency = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inr = (value: unknown) => "INR " + currency.format(Number(value));
const ascii = /^[\x20-\x7e]*$/;

function escapePdf(line: string) {
  return line.replace(/[\\()]/g, "\\$&");
}

// Preserve the original UTF-16 text for readers that support marked content.
function actualText(line: string) {
  let hex = "FEFF";
  for (let i = 0; i < line.length; i++) hex += line.charCodeAt(i).toString(16).padStart(4, "0");
  return hex;
}

// Built-in Helvetica has no Indic shaping. Let the browser shape just the
// affected lines at 3x resolution, keeping amounts and other text selectable.
export function invoicePdf(b: Booking, number: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1500;
  canvas.height = 72;
  const ctx = canvas.getContext("2d");
  if (!ctx) return invalid("invoice", "PDF rendering is unavailable. Use Print invoice instead.");
  ctx.scale(3, 3);
  ctx.font = "12px Arial, sans-serif";
  const date = b.scheduledDate
    ? new Date(b.scheduledDate).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })
    : "Unscheduled";
  const lines: string[] = [];
  const segments = new Intl.Segmenter("en-IN", { granularity: "grapheme" });
  function paragraph(value: string) {
    let line = "";
    for (const word of value.trim().split(/\s+/)) {
      const candidate = line ? line + " " + word : word;
      if (ctx!.measureText(candidate).width < 480) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const { segment } of segments.segment(word)) {
        if (ctx!.measureText(line + segment).width >= 480) {
          lines.push(line);
          line = "";
        }
        line += segment;
      }
    }
    lines.push(line);
  }
  paragraph("Service date    " + date);
  paragraph("Customer    " + b.customerName);
  paragraph("Address    " + b.serviceAddress);
  paragraph("Service    " + b.items?.[0]?.name);
  const totals = [
    "Quantity    1     |     Unit price    " + inr(b.subtotal),
    ...(Number(b.discountTotal) ? ["Offer " + b.couponCode + "    -" + inr(b.discountTotal)] : []),
    "Total    " + inr(b.payableTotal),
    "Paid    " + inr(b.advancePaid),
    "Balance    " +
      inr((Math.round(Number(b.payableTotal) * 100) - Math.round(Number(b.advancePaid) * 100)) / 100),
  ];
  const pages: string[][] = [];
  while (lines.length) pages.push(lines.splice(0, 24));
  if (pages.at(-1)!.length + totals.length > 24) pages.push([]);
  pages.at(-1)!.push(...totals);

  // Object streams contain ASCII or single-byte JPEG data. Track byte offsets
  // explicitly so cross references stay valid across scripts and page breaks.
  const objects: Blob[] = [];
  function add(...parts: BlobPart[]) {
    return objects.push(new Blob(parts));
  }
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add("");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  const ids = pages.map((rows, index) => {
    const images: string[] = [];
    let stream = "0.02 0.42 0.41 rg BT /B 20 Tf 48 778 Td (ServeFlow    /    Demo invoice) Tj ET\n";
    stream +=
      "0.1 0.16 0.2 rg BT /F 12 Tf 48 748 Td (" +
      escapePdf(number + "     |     " + b.bookingNo) +
      ") Tj ET\n";
    stream += "0.8 G 48 728 m 547 728 l S\n";
    rows.forEach((line, i) => {
      const y = 696 - 26 * i;
      const font = line.startsWith("Balance    ") ? "/B" : "/F";
      if (ascii.test(line)) {
        stream += "BT " + font + " 12 Tf 48 " + y + " Td (" + escapePdf(line) + ") Tj ET\n";
        return;
      }
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 500, 24);
      ctx.fillStyle = "#192933";
      ctx.fillText(line, 0, 16, 500);
      const jpeg = Uint8Array.from(atob(canvas.toDataURL("image/jpeg", 0.97).split(",")[1]), (c) =>
        c.charCodeAt(0),
      );
      const id = add(
        "<< /Type /XObject /Subtype /Image /Width 1500 /Height 72 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
          jpeg.length +
          " >>\nstream\n",
        jpeg,
        "\nendstream",
      );
      images.push("/I" + i + " " + id + " 0 R");
      stream +=
        "/Span << /ActualText <" +
        actualText(line) +
        "> >> BDC BT /F 12 Tf 3 Tr 48 " +
        y +
        " Td ( ) Tj 0 Tr ET EMC\n";
      stream += "q 500 0 0 24 48 " + (y - 8) + " cm /I" + i + " Do Q\n";
    });
    stream +=
      "BT /F 10 Tf 48 50 Td (Fictional records. Not a tax invoice.) Tj 430 0 Td (Page " +
      (index + 1) +
      " of " +
      pages.length +
      ") Tj ET\n";
    const content = add("<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream");
    return add(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F 3 0 R /B 4 0 R >> /XObject << " +
        images.join(" ") +
        " >> >> /Contents " +
        content +
        " 0 R >>",
    );
  });
  objects[1] = new Blob([
    "<< /Type /Pages /Count " + ids.length + " /Kids [" + ids.map((id) => id + " 0 R").join(" ") + "] >>",
  ]);
  const parts = [new Blob(["%PDF-1.4\n"])];
  let offset = parts[0].size;
  let xref = "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  objects.forEach((obj, i) => {
    xref += String(offset).padStart(10, "0") + " 00000 n \n";
    const part = new Blob([i + 1 + " 0 obj\n", obj, "\nendobj\n"]);
    parts.push(part);
    offset += part.size;
  });
  return new Blob(
    [
      ...parts,
      xref,
      "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + offset + "\n%%EOF\n",
    ],
    { type: "application/pdf" },
  );
}
