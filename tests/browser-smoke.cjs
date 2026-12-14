const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const response = await page.goto(
      "https://cdctygruztogbklmjtne.supabase.co/functions/v1/erekon-preview/",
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
    assert.ok(finalUrl.startsWith("https://raw.githack.com/793-pixel/e-rekon-bmd/3c3989ced5bfd7253127e0b40a60e6fa10d65799/"), "preview should finish at the pinned audited frontend");
    assert.equal(documentType, "text/html", "browser document must be parsed as HTML");
    assert.match(await page.title(), /Dashboard & Identitas BMD V\.2/);
    await page.waitForSelector("#authForm", { state: "visible", timeout: 15000 });
    assert.equal(await page.locator("#loginScreen").isVisible(), true, "login screen should be visible");
    await page.waitForFunction(() => {
      const loginLogo = document.querySelector(".login-brand img");
      const sidebarLogo = document.querySelector("#sbLogo");
      return loginLogo && sidebarLogo && loginLogo.complete && sidebarLogo.complete &&
        loginLogo.naturalWidth > 0 && sidebarLogo.naturalWidth > 0;
    }, null, { timeout: 15000 });
    const imageAssets = await page.evaluate(async () => {
      const image = new Image();
      image.src = new URL("./assets/bukit.jpg", location.href).href;
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("Dashboard/login background image failed to load"));
      });
      return { width: image.naturalWidth, height: image.naturalHeight };
    });
    assert.ok(imageAssets.width > 0 && imageAssets.height > 0, "login/dashboard background photo should load");
    const appSource = fs.readFileSync("script.js", "utf8");
    const appendixBlock = appSource.match(/var h = buildHalamanBA[\s\S]*?\]\.forEach\(function\(la\)/);
    assert.ok(appendixBlock, "BAR appendix definition should exist");
    assert.equal((appendixBlock[0].match(/\{ no:/g) || []).length, 7, "BAR must contain exactly seven asset appendices after the two balance appendices");
    assert.match(appendixBlock[0], /keys:\['aset_rb','aset_tb','aset_mp'\]/, "Aset Lainnya must combine the three separate mutation groups");
    assert.doesNotMatch(appendixBlock[0], /k:'persediaan'/, "Persediaan must not be an additional BAR appendix");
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
    process.stdout.write("OK: live browser loaded E-REKON login screen, logos and background photo; BAR/PDF regressions passed.\\n");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
