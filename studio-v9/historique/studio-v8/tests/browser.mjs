import fs from "node:fs";
import { parseMidi } from "midi-file";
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
  for (const width of process.env.WIDTH
    ? [+process.env.WIDTH]
    : [1366, 390, 360]) {
    const page = await browser.newPage({
      isMobile: width < 600,
      hasTouch: width < 600,
      viewport: { width, height: 844 },
    });
    await page.addInitScript(() => {
      const connect = AudioNode.prototype.connect;
      window.peak = 0;
      AudioNode.prototype.connect = function (dest, ...args) {
        if (dest instanceof AudioDestinationNode) {
          const tap = this.context.createAnalyser(),
            a = new Float32Array(2048);
          connect.call(this, tap);
          let n = 0;
          const tick = setInterval(() => {
            tap.getFloatTimeDomainData(a);
            window.peak = Math.max(window.peak, ...a);
            if (++n > 35) clearInterval(tick);
          }, 20);
        }
        return connect.call(this, dest, ...args);
      };
    });
    page.setDefaultTimeout(7000);
    page.on("pageerror", (e) => console.error(e));

    await page.setViewportSize({ width, height: 844 });
    const failures = [];
    page.on("response", (r) => {
      if (r.status() >= 400) failures.push(r.url());
    });
    await page.goto(base);
    assert.deepEqual(failures, []);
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
        () => document.querySelector("audio").currentTime > 10.7,
      ),
    );
    await page.click('[title="Pause"]');
    const target = page
      .locator(".measure")
      .nth(5)
      .getByText("Emaj7/B", { exact: true });
    if (width < 600) await target.tap();
    else await target.click();
    await page.waitForTimeout(400);
    const peak = await page.evaluate(() => window.peak);
    console.log("peak", peak);
    assert(peak > 0.001);
    assert.equal(await page.locator(".chord").innerText(), "Emaj7/B");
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
    const json = JSON.parse(fs.readFileSync(await (await download).path()));
    assert.equal(json.display.cells[0][0].id, "F#m7");
    const event = page.waitForEvent("download");
    const btn = page.getByTitle("Exporter les accords en MIDI");
    if (width < 600) await btn.tap();
    else await btn.click();
    const file = await event;
    assert.match(file.suggestedFilename(), /\.mid$/);
    const bytes = fs.readFileSync(await file.path()),
      m = parseMidi(bytes);
    assert.equal(m.header.format, 0);
    assert.equal(m.header.ticksPerBeat, 480);
    const track = m.tracks[0],
      notes = track.filter((x) => x.type === "noteOn");
    assert.deepEqual(
      notes.slice(0, 4).map((x) => x.noteNumber),
      [66, 69, 73, 76],
    );
    assert.equal(
      notes.length,
      track.filter((x) => x.type === "noteOff").length,
    );
    assert.equal(track.at(-1).type, "endOfTrack");
    assert.equal(
      track[0].microsecondsPerBeat,
      Math.round(60000000 / json.display.bpm),
    );
    console.log(file.suggestedFilename(), bytes.length, notes.length, "notes");
    await page.getByTitle("Cadences possibles").click();
    await page.waitForSelector("[role=dialog]");
    await page.getByTitle("Fermer").click();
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
