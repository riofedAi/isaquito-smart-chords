import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(process.env.TOOL_ROOT || import.meta.url);
const { chromium } = require("playwright");
const chrome = require("@sparticuz/chromium");
const child = spawn(process.execPath, ["server.mjs"], {
  env: { ...process.env, HOST: "127.0.0.1", PORT: "0" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  const [chunk] = await once(child.stdout, "data");
  const base = JSON.parse(chunk.toString()).url;
  browser = await chromium.launch({
    executablePath: await chrome.executablePath(),
    args: [
      ...chrome.args,
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  page.on("pageerror", (e) => console.error(e));
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(base);
    await page.waitForSelector(".neck");
    await page.waitForTimeout(350);
    console.log(
      width,
      await page.locator(".sounding").innerText(),
      await page.locator(".time").innerText(),
    );
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    if (process.env.SNAP)
      await page.screenshot({
        path: `snap${width}.jpg`,
        quality: 80,
        fullPage: true,
      });
    await page.click('[title="Lecture"]');
    await page.waitForTimeout(450);
    assert(
      await page.evaluate(
        () => document.querySelector("audio").currentTime > 15.7,
      ),
    );
    await page.click('[title="Pause"]');
    await page
      .locator(".measure")
      .nth(5)
      .getByText("E/B", { exact: true })
      .click();
    assert.equal(await page.locator(".chord").innerText(), "E/B");
    await page.click("text=Piano");
    await page.waitForSelector(".keys .hit");
    await page.click("text=Guitare");
    await page.click('[title="Position suivante"]');
    await page.click('[title="Modifier les accords"]');
    await page.locator(".group button").first().click();
    await page.fill("input[list]", "F#m7");
    await page.click("text=Appliquer");
    assert.equal(
      await page.locator(".group button").first().textContent(),
      "F♯m7",
    );
    const download = page.waitForEvent("download");
    await page.click(".export");
    assert((await download).suggestedFilename().endsWith(".json"));
    await page.click("text=Bibliothèque");
    await page.locator(".file").nth(1).click();
    await page.waitForSelector('h1:text("Refais ma vie")');
    await page.click("nav button:last-child");
    await page.waitForSelector("text=À l’écoute");
    await page.click('[title="Fermer"]');
    const buf = Buffer.alloc(44 + 96000);
    buf.write("RIFF");
    buf.writeUInt32LE(buf.length - 8, 4);
    buf.write("WAVEfmt ", 8);
    buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(48000, 24);
    buf.writeUInt32LE(96000, 28);
    buf.writeUInt16LE(2, 32);
    buf.writeUInt16LE(16, 34);
    buf.write("data", 36);
    buf.writeUInt32LE(96000, 40);
    await page.setInputFiles("input[type=file]", {
      name: "Import.wav",
      buffer: buf,
      mimeType: "audio/wav",
    });
    await page.waitForSelector('h1:text("Import")');
    console.log("Parcours OK", width);
  }
} finally {
  await browser?.close();
  child.kill();
}
