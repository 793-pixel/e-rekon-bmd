const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const pageErrors = [];
    const failedRequests = [];
    const browserConsoleErrors = [];
    page.on("requestfailed", (request) => failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
    page.on("console", (message) => { if (message.type() === "error") browserConsoleErrors.push(message.text()); });
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const response = await page.goto(
      "https://cdctygruztogbklmjtne.supabase.co/functions/v1/erekon-preview/?v=20261214-2",
      { waitUntil: "networkidle", timeout: 60000 }
    );
    assert.ok(response && response.ok(), "preview document should return HTTP 200");
    if ((await page.title()) === "External Content Notice | rawgit.hack") {
      await page.getByRole("button", { name: "Open the page", exact: true }).click();
      await page.waitForLoadState("load");
    }
    const finalUrl = page.url();
    const documentType = await page.evaluate(() => document.contentType);
    const responseHeaders = await response.allHeaders();
    process.stdout.write("Final URL: " + finalUrl + "; document type: " + documentType + "; navigation response type: " + responseHeaders["content-type"] + "\n");
    assert.ok(finalUrl.startsWith("https://raw.githack.com/793-pixel/e-rekon-bmd/249709551e74f9929ccabca546d6dd8c93ca0aec/"), "preview should finish at the pinned audited frontend");
    assert.equal(documentType, "text/html", "browser document must be parsed as HTML");
    assert.match(await page.title(), /Dashboard & Identitas BMD V\.2/);
    await page.waitForSelector("#authForm", { state: "visible", timeout: 15000 });
    assert.equal(await page.locator("#loginScreen").isVisible(), true, "login screen should be visible");
    await page.waitForTimeout(4000);
    const logoState = await page.evaluate(() => {
      const image = document.querySelector(".login-brand img");
      return image ? { src: image.src, complete: image.complete, width: image.naturalWidth, height: image.naturalHeight } : null;
    });
    process.stdout.write("Login logo state: " + JSON.stringify(logoState) + "\\n");
    process.stdout.write("Failed requests: " + JSON.stringify(failedRequests) + "\\n");
    process.stdout.write("Console errors: " + JSON.stringify(browserConsoleErrors) + "\\n");
    assert.ok(logoState && logoState.complete && logoState.width > 0, "login logo image must load");
    const logoAsset = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("Sidebar logo asset failed to load: " + image.src));
      });
      return { width: image.naturalWidth, height: image.naturalHeight };
    }, logoState.src);
    assert.ok(logoAsset.width > 0 && logoAsset.height > 0, "shared sidebar/PDF logo asset should load");
    const styleSource = fs.readFileSync("style.css", "utf8");
    const backgroundUrl = styleSource.match(/url\("(https:\/\/raw\.githubusercontent\.com\/[^"]+\/assets\/bukit\.jpg)"\)/)?.[1];
    assert.ok(backgroundUrl, "login/dashboard background image should use an explicit asset URL");
    const imageAssets = await page.evaluate(async (url) => {
      const image = new Image();
      image.src = url;
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("Dashboard/login background image failed to load: " + image.src));
      });
      return { width: image.naturalWidth, height: image.naturalHeight };
    }, backgroundUrl);
    assert.ok(imageAssets.width > 0 && imageAssets.height > 0, "login/dashboard background photo should load");
    const appSource = fs.readFileSync("script.js", "utf8");
    assert.ok(appSource.includes("var LOGO_SPN = 'https://raw.githubusercontent.com/793-pixel/e-rekon-bmd/"), "sidebar and PDF should use the verified logo asset URL");
    assert.ok(appSource.includes("if (sbImg) { sbImg.src = LOGO_SPN;"), "sidebar logo should be assigned from the shared logo asset");
    const appendixBlock = appSource.match(/var h = buildHalamanBA[\s\S]*?\]\.forEach\(function\(la\)/);
    assert.ok(appendixBlock, "BAR appendix definition should exist");
    assert.equal((appendixBlock[0].match(/\{ no:/g) || []).length, 7, "BAR must contain exactly seven asset appendices after the two balance appendices");
    assert.match(appendixBlock[0], /keys:\['aset_rb','aset_tb','aset_mp'\]/, "Aset Lainnya appendix must combine the three separate mutation groups");
    assert.doesNotMatch(appendixBlock[0], /k:'persediaan'/, "Persediaan must not be an additional BAR appendix");
    const saldoBlock = appSource.match(/function buildLampRekap[\s\S]*?function labelUraianMutasiPDF/);
    assert.ok(saldoBlock, "Saldo Awal/Akhir recap builder should exist");
    assert.match(saldoBlock[0], /lbl:'Aset Lainnya', keys:\['aset_rb','aset_tb','aset_mp'\]/, "Saldo Awal/Akhir must show one combined Aset Lainnya row");
    assert.doesNotMatch(saldoBlock[0], /Aset Kondisi Rusak Berat\/Hilang\/Lainnya|Aset yang dimanfaatkan Pihak Lain|Aset Tidak Berwujud/, "Saldo recap must not split the three Aset Lainnya components");
    const printCss = fs.readFileSync("style.css", "utf8");
    assert.match(printCss, /\.pg:last-of-type \{ page-break-after:auto; break-after:auto; \}/, "the final PDF page must not force an extra blank page");
    assert.match(appSource, /<span class="print-user-footer"/, "print footer should remain present");
    assert.equal(await page.locator("#authForm input[type=password]").count(), 1, "password field should be present");
    assert.equal(await page.locator("#authForm button[type=submit]").count(), 1, "login submit button should be present");
    const tokenState = await page.evaluate(() => ({
      stored: sessionStorage.getItem("EREKON_SESSION_TOKEN"),
      global: window.EREKON_SESSION_TOKEN,
    }));
    assert.equal(tokenState.stored, null, "session token must not be persisted on the shared CDN origin");
    assert.equal(tokenState.global, undefined, "session token must not be exposed on window");
    const apiSmoke = await page.evaluate(async () => {
      const response = await fetch("https://cdctygruztogbklmjtne.supabase.co/functions/v1/erekon-api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        referrerPolicy: "unsafe-url",
        body: JSON.stringify({ action: "login", username: "x", password: "x" }),
      });
      return { status: response.status, body: await response.json() };
    });
    assert.equal(apiSmoke.status, 401, "legitimate app path should reach the API without logging in");
    assert.deepEqual(pageErrors, [], "page should not throw runtime JavaScript errors");
    process.stdout.write("OK: live browser loaded E-REKON login screen, both logos and background photo; BAR/PDF regression checks passed.\n");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
