import { preview } from "vite";
import chromium from "@sparticuz/chromium";
import { chromium as engine } from "playwright";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1" } });
const browser = await engine.launch({
  executablePath: await chromium.executablePath(),
  args: chromium.args,
  headless: true,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 900 },
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto(server.resolvedUrls.local[0]);
  const click = (t) => page.getByText(t, { exact: true }).first().click();
  await page.waitForSelector(".chord");
  await page.evaluate(() => document.fonts.ready);
  if (process.env.CAPTURE) await page.screenshot({ path: "preview.png" });
  assert.equal(await page.locator(".chord strong").first().textContent(), "B");
  await page.locator(".chord").nth(1).click();
  assert.equal(
    await page.locator("audio").evaluate((a) => a.currentTime),
    1.024,
  );
  await page.locator(".play").click();
  await page.waitForTimeout(600);
  assert(await page.locator("audio").evaluate((a) => a.currentTime > 1.1));
  await page.locator(".play").click();
  await click("Expert");
  await page.waitForSelector(".details");
  await click("Simplifié");
  await click("Corriger");
  await page.locator(".chord").first().click();
  await page.locator(".modal input").fill("Emaj7");
  await click("Enregistrer");
  await page.waitForSelector(".modal", { state: "hidden" });
  assert.equal(
    await page.locator(".chord strong").first().textContent(),
    "Emaj7",
  );
  for (const x of ["JSON", "MIDI", "CSV"]) {
    await click("Exporter");
    const wait = page.waitForEvent("download");
    await click(x);
    console.log((await wait).suggestedFilename());
  }
  await click("Comparaison");
  await page.waitForSelector(".errors button");
  await page
    .locator(".review select")
    .first()
    .selectOption({ label: "ChordMini" });
  await page.waitForSelector(".errors button");
  await click("Rapport");
  await page.waitForSelector("table");
  await click("Studio");
  await page.locator(".track").click();
  await click("Il nous appartient tous");
  await page.waitForSelector(".chord");
  await page.setViewportSize({ width: 375, height: 812 });
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= 375),
  );
  const wav = Buffer.alloc(96044);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(48000, 24);
  wav.writeUInt32LE(96000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(96000, 40);
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "silence.wav", mimeType: "audio/wav", buffer: wav });
  await page.locator(".track").getByText("silence").waitFor();
  assert.equal(await page.locator(".chord strong").first().textContent(), "N");
  console.log("Import WAV analysé par Worker : N");
  assert.deepEqual(errors, []);
  console.log(
    "OK : lecture, recherche, vues, correction, exports, comparaison, rapport, morceau, largeur mobile",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
