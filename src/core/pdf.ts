// A minimal vector PDF writer: just the shapes the punch card needs, at exact physical size.
import type { Page, Shape } from "./layout";

const PT = 72 / 25.4;
const KAPPA = 0.5523;

// Helvetica widths for centred text (note names and digits).
const WIDTH: Record<string, number> = { A: 0.667, B: 0.667, C: 0.722, D: 0.722, E: 0.667, F: 0.611, G: 0.778 };
const textWidth = (s: string, size: number) => [...s].reduce((w, c) => w + (WIDTH[c] ?? 0.556), 0) * size;

const num = (v: number) => String(+v.toFixed(4));
const escape = (s: string) => s.replace(/[^\x20-\x7e\xa0-\xff]/g, "?").replace(/[\\()]/g, "\\$&");

function draw(shape: Shape, height: number): string {
  const X = (x: number) => num(x * PT);
  const Y = (y: number) => num((height - y) * PT);
  switch (shape.k) {
    case "line": {
      const dash = shape.dash ? `[${shape.dash.map((d) => num(d * PT)).join(" ")}] 0 d` : "[] 0 d";
      return `${num(shape.grey ?? 0)} G ${num(shape.w * PT)} w ${dash} ${X(shape.x1)} ${Y(shape.y1)} m ${X(shape.x2)} ${Y(shape.y2)} l S`;
    }
    case "hole": {
      const { x, y, r } = shape;
      const k = r * KAPPA;
      const curve = (...p: number[]) => `${X(p[0])} ${Y(p[1])} ${X(p[2])} ${Y(p[3])} ${X(p[4])} ${Y(p[5])} c`;
      const c = Math.min(r * 0.45, 0.5);
      return [
        `0 G 0.8 g ${num(0.2 * PT)} w [] 0 d ${X(x + r)} ${Y(y)} m`,
        curve(x + r, y + k, x + k, y + r, x, y + r),
        curve(x - k, y + r, x - r, y + k, x - r, y),
        curve(x - r, y - k, x - k, y - r, x, y - r),
        curve(x + k, y - r, x + r, y - k, x + r, y),
        "b",
        `${X(x - c)} ${Y(y)} m ${X(x + c)} ${Y(y)} l ${X(x)} ${Y(y - c)} m ${X(x)} ${Y(y + c)} l S`,
      ].join("\n");
    }
    case "text": {
      const x = shape.anchor === "middle" ? shape.x - textWidth(shape.s, shape.size) / 2 : shape.x;
      return `BT ${num(shape.grey ?? 0)} g /F1 ${num(shape.size * PT)} Tf ${X(x)} ${Y(shape.y)} Td (${escape(shape.s)}) Tj ET`;
    }
    case "poly":
      return `0 g ${shape.pts.map(([x, y], i) => `${X(x)} ${Y(y)} ${i ? "l" : "m"}`).join(" ")} f`;
  }
}

export function toPdf(pages: Page[], title: string): Uint8Array<ArrayBuffer> {
  const objects = [
    // PrintScaling None asks PDF viewers to default to 100%.
    "<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    `<< /Title (${escape(title)}) /Producer (Music Box Maker) >>`,
  ];
  pages.forEach((page, i) => {
    const content = page.shapes.map((s) => draw(s, page.height)).join("\n");
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(page.width * PT)} ${num(page.height * PT)}] ` +
        `/Resources << /Font << /F1 3 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  });
  // Every character is a single byte (Latin-1), so string offsets are byte offsets.
  let out = "%PDF-1.7\n";
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (c) => c.charCodeAt(0));
}
