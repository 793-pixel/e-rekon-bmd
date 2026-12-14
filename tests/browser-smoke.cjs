const assert = require("node:assert/strict");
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
    const finalUrl = page.url();
    const documentType = await page.evaluate(() => document.contentType);
    const responseHeaders = await response.allHeaders();
    process.stdout.write("Final URL: " + finalUrl + "; document type: " + documentType + "; navigation response type: " + responseHeaders["content-type"] + "\\n");
    assert.ok(finalUrl.includes("/storage/v1/object/public/erekon-preview-static/index.html"), "preview should finish at the project-owned Storage page");
    assert.match(documentType || "", /text\\/html/i, "browser document must be parsed as HTML");
    assert.match(await page.title(), /Dashboard & Identitas BMD V\.2/);
    await page.waitForSelector("#authForm", { state: "visible", timeout: 15000 });
    assert.equal(await page.locator("#loginScreen").isVisible(), true, "login screen should be visible");
    assert.equal(await page.locator("#authForm input[type=password]").count(), 1, "password field should be present");
    assert.equal(await page.locator("#authForm button[type=submit]").count(), 1, "login submit button should be present");
    assert.deepEqual(pageErrors, [], "page should not throw runtime JavaScript errors");
    process.stdout.write("OK: live browser loaded E-REKON login screen with no page errors.\n");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
