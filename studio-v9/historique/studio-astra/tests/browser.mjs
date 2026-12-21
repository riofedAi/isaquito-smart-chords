import { chromium } from "playwright";
import binary from "@sparticuz/chromium";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: await binary.executablePath(),
  args: binary.args,
  headless: true,
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 970 } });
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  await p.goto(process.argv[2] || "http://127.0.0.1:8765");
  const click = async (s) => p.getByText(s, { exact: true }).first().click();
  await p.waitForSelector(".tile.current");
  await p.waitForTimeout(500);
  await p.screenshot({ path: "/tmp/desktop.png" });
  await p.locator(".tile").first().click();
  await p.locator(".play").click();
  await p.waitForFunction(
    () =>
      document.querySelector("audio").currentTime > 0.2 &&
      !document.querySelector("audio").paused,
  );
  await p.locator(".play").click();
  await p.locator("input[type=file]").setInputFiles("public/horizons.wav");
  await p.waitForSelector('.info h2:text-is("horizons")');
  assert.equal(await p.locator(".tile").count(), 31);
  assert.equal(await p.locator(".tile b").first().textContent(), "Am");
  await p.getByTitle("Monter d’un demi-ton").click();
  assert.equal(await p.locator(".tile b").first().textContent(), "A#m");
  await click("Exporter");
  const ready = p.waitForEvent("download");
  await click("CSV");
  const file = await ready;
  console.log("export", file.suggestedFilename());
  await click("Bibliothèque");
  await click("Horizons · Démo");
  await click("Bibliothèque");
  await p.locator('.dialog .row button:text-is("horizons")').click();
  await p
    .locator("input[type=file]")
    .setInputFiles({
      name: "vide.wav",
      mimeType: "audio/wav",
      buffer: Buffer.from("incorrect"),
    });
  await p.waitForSelector(".toast");
  await p.locator(".toast").click();
  if (process.env.TEST_MP3) {
    await p.locator("input[type=file]").setInputFiles(process.env.TEST_MP3);
    await p.waitForSelector('.info p:text("MP3")');
    await p.locator(".play").click();
    await p.waitForFunction(
      () =>
        document.querySelector("audio").currentTime > 0.1 &&
        !document.querySelector("audio").paused,
    );
    await p.locator(".play").click();
    console.log("OK import MP3 et lecture");
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(200);
  await p.screenshot({ path: "/tmp/phone.png" });
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
  assert.deepEqual(errors, []);
  console.log(
    "OK lecture, import WAV, 31 segments, transposition, export, bibliothèque, fichier invalide, largeur mobile",
  );
} finally {
  await browser.close();
}
