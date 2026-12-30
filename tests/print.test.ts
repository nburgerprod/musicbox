import { describe, expect, it } from "vitest";
import { arrange, newDoc } from "../src/core/arrange";
import { EXAMPLE } from "../src/core/example";
import { cardHoles, type Hole, layoutStrip, testCardHoles } from "../src/core/layout";
import { toPdf } from "../src/core/pdf";
import { THIRTY_NOTE } from "../src/core/profiles";

const MM = 25.4 / 72;
const read = (holes: Hole[], paper: "a4" | "letter" = "a4") => {
  const job = layoutStrip(holes, THIRTY_NOTE, paper, "Tune (é) ♫");
  const pdf = new TextDecoder("latin1").decode(toPdf(job.pages, "Tune (é) ♫"));
  const [, w, h] = pdf.match(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/)!.map(Number);
  // A hole starts at its rightmost point, one radius from the centre.
  const centres = [...pdf.matchAll(/^0 G 0\.8 g .* ([\d.]+) ([\d.]+) m$/gm)].map((m) => ({ x: +m[1] * MM - 1, y: (h - +m[2]) * MM }));
  return { job, pdf, width: w * MM, height: h * MM, centres };
};

describe("punch card", () => {
  it("is true to size, read back from the PDF itself", () => {
    const { width, height, centres } = read([{ lane: 0, at: 8 }, { lane: 29, at: 8 }, { lane: 0, at: 48 }]);
    expect(width).toBeCloseTo(210, 2);
    expect(height).toBeCloseTo(297, 2);
    expect(centres[1].x - centres[0].x).toBeCloseTo(58, 2);
    expect(centres[2].y - centres[0].y).toBeCloseTo(40, 2);
    expect(centres[0].x).toBeCloseTo(10 + 6, 2);
  });
  it("prints every hole once and never on a join", () => {
    const holes = Array.from({ length: 400 }, (_, i) => ({ lane: i % 30, at: 8 + i * 4 }));
    for (const paper of ["a4", "letter"] as const) {
      const { job, centres } = read(holes, paper);
      expect(centres).toHaveLength(400);
      expect(job.pieces).toBeGreaterThan(5);
      expect(job.tightJoins).toBe(0);
      for (const page of job.pages)
        for (const s of page.shapes)
          if (s.k === "hole") expect(s.y > 22 && s.y < page.height - 22 && s.x > 10 && s.x < page.width - 24).toBe(true);
    }
  });
  it("says when a join can't avoid a hole", () => {
    expect(read(Array.from({ length: 400 }, (_, i) => ({ lane: i % 30, at: 8 + i }))).job.tightJoins).toBeGreaterThan(0);
  });
  it("writes correct cross-reference offsets and escapes the title", () => {
    const { pdf } = read(testCardHoles(THIRTY_NOTE));
    const start = Number(pdf.match(/startxref\n(\d+)/)![1]);
    expect(pdf.slice(start, start + 4)).toBe("xref");
    [...pdf.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => expect(pdf.slice(+m[1]).startsWith(`${i + 1} 0 obj`)).toBe(true));
    expect(pdf).toContain("Tune \\(é\\) ?");
    expect(pdf).toContain("/PrintScaling /None");
  });
  it("trims silence before the first note but keeps the grid", () => {
    const doc = { ...newDoc(EXAMPLE), feed: 8, range: { from: 12, to: 99 } };
    expect(cardHoles(arrange(EXAMPLE, doc, THIRTY_NOTE), THIRTY_NOTE)[0].at).toBe(8);
  });
});
