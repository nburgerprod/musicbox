import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/");
});
test.afterEach(() => expect(errors).toEqual([]));

const paste = async (page: Page, data: unknown) => {
  await page.getByLabel("Paste its whole answer here").fill(typeof data === "string" ? data : JSON.stringify(data));
  await page.getByRole("button", { name: "Import answer" }).click();
};
const tune = (notes: [number, number][], extra = {}) => ({
  version: 1,
  tempo: null,
  tracks: [{ name: "Melody", notes: notes.map(([pitch, start]) => ({ pitch, start, duration: 0.5 })) }],
  warnings: [],
  ...extra,
});

test("example: fix, play, print, and carry on after a reload", async ({ page }) => {
  await page.getByRole("button", { name: "Open the example" }).click();
  const fix = page.getByRole("button", { name: "Move them all to the nearest octave" });
  await expect(fix).toBeVisible();
  await fix.click();
  await expect(page.getByText("100% of notes play")).toBeVisible();

  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByText("Original", { exact: true }).click(); // switches without stopping
  await page.getByRole("button", { name: "Pause" }).click();

  await page.getByRole("button", { name: "Print card" }).click();
  const [pdf] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF" }).click()]);
  expect((await readFile(await pdf.path())).subarray(0, 5).toString()).toBe("%PDF-");
  const [midi] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download MIDI" }).click()]);
  const path = await midi.path();

  await page.reload();
  await page.getByRole("button", { name: /Carry on with/ }).click();
  await expect(page.getByText("100% of notes play")).toBeVisible();

  // The exported file fits the box exactly as it is.
  await page.getByRole("button", { name: "Tunes" }).click();
  await page.locator("input[type=file]").setInputFiles({ name: "again.mid", mimeType: "audio/midi", buffer: await readFile(path) });
  await expect(page.getByRole("radio", { name: /Original key.*Best fit/ })).toBeChecked();
  await expect(page.getByText("100% of notes play")).toBeVisible();
});

test("bad JSON explains itself; good JSON shows its warnings", async ({ page }) => {
  await paste(page, tune([[200, 0]]));
  await expect(page.getByRole("alert")).toContainText("Track 1, note 1: pitch");
  await paste(page, tune([[72, 0]], { warnings: ["Bar 2 is blurred"] }));
  await expect(page.getByText("Bar 2 is blurred")).toBeVisible();
  await expect(page.getByText("No speed was given")).toBeVisible();
});

test("repeats: more card clears them, undo brings them back", async ({ page }) => {
  await paste(page, tune([[72, 0], [72, 0.25], [74, 1]]));
  await expect(page.getByText("1 repeat too close together")).toBeVisible();
  await page.getByRole("button", { name: "Use 32 mm per beat" }).click();
  await expect(page.getByText("Every note will play")).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(page.getByText("1 repeat too close together")).toBeVisible();
});

test("notes: select, move, leave out, add and reset", async ({ page }) => {
  await paste(page, tune([[72, 0], [54, 4], [74, 5]]));
  // Force the original key so F#3 has nowhere to go.
  const inspector = page.locator(".inspector");
  const canvas = page.locator(".roll canvas");
  await canvas.scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Add notes" }).click();
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + 46 + 36 * 8 + 2, box.y + 120);
  await expect(inspector).toContainText("at beat 8. You added this.");
  await page.getByRole("button", { name: "Add notes" }).click();

  const x = box.x + 46 + 36 * 8 + 3;
  await page.mouse.move(x, box.y + 120);
  await page.mouse.down();
  await page.mouse.move(x + 36, box.y + 120, { steps: 5 });
  await page.mouse.up();
  await expect(inspector).toContainText("at beat 9");

  await page.keyboard.press("Delete");
  await expect(inspector).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await page.getByRole("button", { name: "Undo all note edits" }).click();
  await expect(page.getByRole("button", { name: "Undo all note edits" })).toHaveCount(0);
});

test("range and box settings", async ({ page }) => {
  await page.getByRole("button", { name: "Open the example" }).click();
  await page.getByText("Use only part of the tune").click();
  await page.getByLabel("To beat").fill("6");
  await page.getByLabel("To beat").press("Enter");
  await expect(page.locator(".keys b").first()).toContainText("of 11");
  await page.getByRole("button", { name: /30-note music box/ }).click();
  await page.getByLabel("Card width").fill("40");
  await expect(page.getByRole("alert")).toContainText("don't fit across");
  await page.getByLabel("Card width").fill("71");
  await page.getByLabel("I've checked these").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Checked against your box")).toBeVisible();
});

test("copying falls back to selectable text without a clipboard", async ({ page }) => {
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await page.getByRole("button", { name: "Copy transcription prompt" }).click();
  await expect(page.getByText("Couldn't copy: select the text instead")).toBeVisible();
  await expect(page.locator(".prompt")).toBeVisible();
});
