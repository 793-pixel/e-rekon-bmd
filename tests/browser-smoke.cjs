const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");
const { PDFDocument } = require("pdf-lib");

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const pageErrors = [];
    const failedRequests = [];
    const browserConsoleErrors = [];
    let popupCount = 0;
    page.on("popup", () => { popupCount += 1; });
    page.on("requestfailed", (request) => failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
    page.on("console", (message) => { if (message.type() === "error") browserConsoleErrors.push(message.text()); });
    page.on("pageerror", (error) => pageErrors.push(error.message));
    const response = await page.goto(
      "https://cdctygruztogbklmjtne.supabase.co/functions/v1/erekon-preview/?v=20261215-browser-smoke",
      { waitUntil: "networkidle", timeout: 60000 }
    );
    assert.ok(response && response.ok(), "preview document should return HTTP 200");
    await page.waitForFunction(() => window.XLSX && window.XLSX.version, null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => window.XLSX.version), "0.20.3", "patched SheetJS version must load in the preview browser");
    if ((await page.title()) === "External Content Notice | rawgit.hack") {
      await page.getByRole("button", { name: "Open the page", exact: true }).click();
      await page.waitForLoadState("load");
    }
    const finalUrl = page.url();
    const documentType = await page.evaluate(() => document.contentType);
    const responseHeaders = await response.allHeaders();
    process.stdout.write("Final URL: " + finalUrl + "; document type: " + documentType + "; navigation response type: " + responseHeaders["content-type"] + "\n");
    assert.ok(finalUrl.startsWith("https://793-pixel.github.io/e-rekon-bmd/"), "visual smoke should use the isolated GitHub Pages preview branch");
    assert.equal(documentType, "text/html", "browser document must be parsed as HTML");
    assert.match(await page.title(), /Sikayangan V\.1/);
    await page.waitForSelector("#authForm", { state: "visible", timeout: 15000 });
    assert.equal(await page.locator("#loginScreen").isVisible(), true, "login screen should be visible");
    await page.locator("#loginRegisterLink a").click();
    assert.equal(await page.locator("#operatorRegisterView").isVisible(), true, "Operator registration view should open");
    assert.equal(await page.locator("#operatorRegisterForm input").count(), 4, "registration must contain exactly four fields");
    assert.equal(await page.locator("#operatorRegisterForm #registerFullName").count(), 1, "registration must request full name");
    assert.equal(await page.locator("#operatorRegisterForm #registerUsername").count(), 1, "registration must request username");
    assert.equal(await page.locator("#operatorRegisterForm #registerPassword").count(), 1, "registration must request password");
    assert.equal(await page.locator("#operatorRegisterForm #registerPasswordConfirm").count(), 1, "registration must request password confirmation");
    await page.locator("#operatorRegisterView .login-register-back a").click();
    assert.equal(await page.locator("#authForm").isVisible(), true, "login form should return after registration view closes");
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
    const desktopGrid = await page.evaluate(() => {
      const card = document.querySelector(".login-card");
      if (!card) throw new Error("Login card is missing from the desktop page");
      const tracks = getComputedStyle(card).gridTemplateColumns.trim();
      return tracks && tracks !== "none" ? tracks.split(/\s+/).length : 0;
    });
    assert.equal(desktopGrid, 2, "desktop login layout should retain two columns");
    for (const viewport of [{ width: 768, height: 1024 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      const mobileLayout = await page.evaluate(() => {
        const card = document.querySelector(".login-card").getBoundingClientRect();
        return {
          columns: (() => {
            const card = document.querySelector(".login-card");
            if (!card) return 0;
            const tracks = getComputedStyle(card).gridTemplateColumns.trim();
            return tracks && tracks !== "none" ? tracks.split(/\s+/).length : 0;
          })(),
          viewportWidth: window.innerWidth,
          cardLeft: card.left,
          cardRight: card.right,
          documentWidth: document.documentElement.scrollWidth,
          formVisible: document.querySelector("#authForm").getBoundingClientRect().width > 0,
        };
      });
      assert.equal(mobileLayout.columns, 1, "tablet/mobile login layout must stack into one column at " + viewport.width + "px");
      assert.ok(mobileLayout.cardLeft >= -1 && mobileLayout.cardRight <= mobileLayout.viewportWidth + 1,
        "login card must fit the viewport at " + viewport.width + "px");
      assert.ok(mobileLayout.documentWidth <= mobileLayout.viewportWidth + 1,
        "login page must not overflow horizontally at " + viewport.width + "px");
      assert.equal(mobileLayout.formVisible, true, "login form must remain visible on small screens");
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    const styleSource = fs.readFileSync("style.css", "utf8");
    const backgroundUrl = styleSource.match(/url\(["']?([^"')]*Bukit-Khayangan2\.jpg)["']?\)/)?.[1];
    assert.ok(backgroundUrl, "dashboard background should reference the current Bukit-Khayangan2.jpg asset");
    assert.ok(styleSource.includes("https://raw.githubusercontent.com/793-pixel/e-rekon-bmd/main/assets/Bukit-Khayangan2.jpg"),
      "desktop login background should reference the current Bukit-Khayangan2.jpg asset");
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
    assert.ok(appSource.includes("var LOGO_SPN = './assets/logo-spn.png';"), "sidebar and PDF should use the local shared logo asset");
    assert.ok(appSource.includes("window.print();"), "BAR printing must invoke the browser print dialog in the current tab");
    assert.ok(!appSource.includes("var printWindow = window.open"), "BAR printing must not open a new tab or window");
    assert.ok(appSource.includes("if (sbImg) { sbImg.src = LOGO_SPN;"), "sidebar logo should be assigned from the shared logo asset");
    const indexSource = fs.readFileSync("index.html", "utf8");
    assert.ok(indexSource.includes("className='account-menu-toggle'"), "account actions should be grouped under one icon menu");
    assert.ok(indexSource.includes("Ganti Password") && indexSource.includes("Keluar"), "account menu should retain password and logout actions");
    const appendixBlock = appSource.match(/var h = buildHalamanBA[\s\S]*?\]\.forEach\(function\(la\)/);
    assert.ok(appendixBlock, "BAR appendix definition should exist");
    assert.equal((appendixBlock[0].match(/\{ no:/g) || []).length, 7, "BAR must contain exactly seven asset appendices after the two balance appendices");
    assert.match(appendixBlock[0], /keys:\['aset_rb','aset_tb','aset_mp'\]/, "Aset Lainnya appendix must combine the three separate mutation groups");
    assert.doesNotMatch(appendixBlock[0], /k:'persediaan'/, "Persediaan must not be an additional BAR appendix");
    const saldoBlock = appSource.match(/function buildLampRekap[\s\S]*?function labelUraianMutasiPDF/);
    assert.ok(saldoBlock, "Saldo Awal/Akhir recap builder should exist");
    assert.match(saldoBlock[0], /lbl:'Aset Kondisi Rusak Berat', k:'aset_rb'/, "Saldo recap must show Aset Kondisi Rusak Berat separately");
    assert.match(saldoBlock[0], /lbl:'Aset Tidak Berwujud', k:'aset_tb'/, "Saldo recap must show Aset Tidak Berwujud separately");
    assert.match(saldoBlock[0], /lbl:'Aset Dimanfaatkan Pihak Lain', k:'aset_mp'/, "Saldo recap must show Aset Dimanfaatkan Pihak Lain separately");
    assert.match(saldoBlock[0], /lbl:'Akumulasi Amortisasi Aset Tidak Berwujud', k:'akum_amortisasi_atb'/, "Saldo recap must include intangible amortization");
    assert.match(saldoBlock[0], /lbl:'Akumulasi Penyusutan Aset Lainnya', k:'akum_penyusutan_aset_lainnya'/, "Saldo recap must include other-asset depreciation");
    assert.doesNotMatch(saldoBlock[0], /lbl:'Aset Lainnya', keys:\['aset_rb','aset_tb','aset_mp'\]/, "Saldo recap must not combine the three Aset Lainnya components");
    const printCss = fs.readFileSync("style.css", "utf8");
    assert.match(printCss, /#print-area > \.pg:last-child \{ page-break-after:auto; break-after:auto; \}/, "the final PDF page must not force an extra blank page");
    assert.doesNotMatch(appSource, /<span class="print-user-footer"/, "removed print footer must stay absent");
    assert.equal(await page.locator("#authForm input[type=password]").count(), 1, "password field should be present");
    assert.equal(await page.locator("#authForm button[type=submit]").count(), 1, "login submit button should be present");
    const tokenState = await page.evaluate(() => ({
      stored: sessionStorage.getItem("EREKON_SESSION_TOKEN"),
      global: window.EREKON_SESSION_TOKEN,
    }));
    assert.equal(tokenState.stored, null, "session token must not be present before login");
    assert.ok(fs.readFileSync("index.html", "utf8").includes("SESSION_STORAGE_PATH_PREFIX='/e-rekon-bmd/'"), "session persistence must be restricted to the dedicated preview release path");
    assert.equal(tokenState.global, undefined, "session token must not be exposed on window");
    const sampleData = {
      id: { skpd: "A", no: "BAR-UJI", tgl: "2026-12-31", per: "SEMESTER II", tmp: "BKAD" },
      pj: { inst: "BKAD", alm: "Alamat Uji", kaNama: "", kaNip: "", kbNama: "Pejabat BKAD", kbNip: "123" },
      skpd: [{ id: "A", kode: "001", nama: "SKPD Uji", ka: "Kepala SKPD", kaNip: "456", kaGol: "IV/a" }],
      awal: { persediaan: 0, kib_a: 0, kib_b: 0, kib_c: 0, kib_d: 0, kib_e: 0, kib_f: 0, aset_rb: 0, aset_tb: 0, aset_mp: 0, akum_amortisasi_atb: 0, akum_penyusutan_aset_lainnya: 0 },
      peng: { persediaan: 0, kib_a: 0, kib_b: 0, kib_c: 0, kib_d: 0, kib_e: 0, kib_f: 0, aset_rb: 0, aset_tb: 0, aset_mp: 0, akum_amortisasi_atb: 0, akum_penyusutan_aset_lainnya: 0 },
      ket: { persediaan: "", kib_a: "", kib_b: "", kib_c: "", kib_d: "", kib_e: "", kib_f: "", aset_rb: "", aset_tb: "", aset_mp: "" },
      mut: { persediaan: [], kib_a: [], kib_b: [], kib_c: [], kib_d: [], kib_e: [], kib_f: [], aset_rb: [], aset_tb: [], aset_mp: [] },
      cat: { persediaan: "", kib_a: "", kib_b: "", kib_c: "", kib_d: "", kib_e: "", kib_f: "", aset_rb: "", aset_tb: "", aset_mp: "" },
      simda: { rows: [], fileName: "", importedAt: null },
      dataSkpd: { A: {
        awal: { persediaan: 0, kib_a: 0, kib_b: 0, kib_c: 0, kib_d: 0, kib_e: 0, kib_f: 0, aset_rb: 0, aset_tb: 0, aset_mp: 0, akum_amortisasi_atb: 0, akum_penyusutan_aset_lainnya: 0 },
        peng: { persediaan: 0, kib_a: 0, kib_b: 0, kib_c: 0, kib_d: 0, kib_e: 0, kib_f: 0, aset_rb: 0, aset_tb: 0, aset_mp: 0, akum_amortisasi_atb: 0, akum_penyusutan_aset_lainnya: 0 },
        ket: { persediaan: "", kib_a: "", kib_b: "", kib_c: "", kib_d: "", kib_e: "", kib_f: "", aset_rb: "", aset_tb: "", aset_mp: "" },
        mut: { persediaan: [], kib_a: [], kib_b: [], kib_c: [], kib_d: [], kib_e: [], kib_f: [], aset_rb: [], aset_tb: [], aset_mp: [] },
        cat: { persediaan: "", kib_a: "", kib_b: "", kib_c: "", kib_d: "", kib_e: "", kib_f: "", aset_rb: "", aset_tb: "", aset_mp: "" },
      } },
    };
    const mockUser = { id: "00000000-0000-4000-8000-000000000001", name: "Admin Uji", username: "auditadmin", role: "admin", active: true, mustChangePassword: false };
    const mockToken = "a".repeat(64);
    await page.route("**/functions/v1/erekon-api", async (route) => {
      if (route.request().method() === "OPTIONS") {
        await route.fulfill({ status: 200, headers: {
          "Access-Control-Allow-Origin": "https://793-pixel.github.io",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "content-type",
        }, body: "ok" });
        return;
      }
      const body = route.request().postDataJSON();
      let result;
      if (body.action === "login") result = { ok: true, token: mockToken, user: mockUser, mustChangePassword: false };
      else if (body.action === "keepAlive") result = { ok: true, user: mockUser };
      else if (body.action === "loadApplicationData") result = { data: sampleData, revision: 1, user: mockUser };
      else if (body.action === "recordPrint") result = { ok: true, printedBy: "Admin Uji" };
      else if (body.action === "saveApplicationData") result = { ok: true, revision: 2 };
      else result = { ok: true };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(result) });
    });
    await page.evaluate(() => { window.print = () => { window.__printCalled = true; }; });
    await page.locator("#authUsername").fill("auditadmin");
    await page.locator("#authPassword").fill("password-uji");
    await page.locator("#authSubmit").click();
    await page.waitForFunction(() => document.body.classList.contains("erekon-authenticated"));

    // Priority 5: exercise real app views at desktop, tablet, and phone viewport sizes.
    const auditViewports = [
      { name: "desktop", width: 1440, height: 900 },
      { name: "laptop", width: 1280, height: 800 },
      { name: "tablet", width: 768, height: 1024 },
      { name: "phone", width: 390, height: 844 },
      { name: "small-phone", width: 360, height: 800 },
    ];
    const auditRoutes = [
      "dashboard", "identitas", "saldo_awal", "saldo_akhir", "saldo_simda",
      "persediaan", "kib_a", "kib_b", "kib_c", "kib_d", "kib_e", "kib_f",
      "aset_rb", "aset_tb", "aset_mp", "cetak", "monitoring", "verifikasi", "audit",
      "master_skpd", "master_pejabat",
    ];
    const responsiveAudit = [];
    for (const viewport of auditViewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      for (const routeName of auditRoutes) {
        const started = await page.evaluate(() => performance.now());
        await page.evaluate((name) => window.go(name, null), routeName);
        await page.evaluate(() => new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const state = await page.evaluate(() => {
          const main = document.querySelector(".main");
          const app = document.querySelector("#app");
          const title = document.querySelector("#ptitle");
          const rect = main.getBoundingClientRect();
          return {
            title: title?.innerText?.trim() || "",
            appText: app?.innerText?.trim() || "",
            mainVisible: !!main && getComputedStyle(main).display !== "none" && rect.width > 0,
            viewportWidth: innerWidth,
            documentWidth: document.documentElement.scrollWidth,
            bodyWidth: document.body.scrollWidth,
            overflowElements: Array.from(document.querySelectorAll("body *")).map((el) => {
              const r = el.getBoundingClientRect();
              const style = getComputedStyle(el);
              return { tag: el.tagName, id: el.id || "", className: typeof el.className === "string" ? el.className.slice(0, 90) : "",
                left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), position: style.position };
            }).filter((x) => x.width > 0 && (x.right > innerWidth + 1 || x.left < -1)).slice(0, 8),
          };
        });
        const elapsed = await page.evaluate((start) => performance.now() - start, started);
        assert.ok(state.mainVisible, viewport.name + ": main content must remain visible on " + routeName);
        assert.ok(state.title.length > 0, viewport.name + ": page title missing on " + routeName);
        assert.ok(state.appText.length > 0, viewport.name + ": page content missing on " + routeName);
        if (state.documentWidth > state.viewportWidth + 1) {
          responsiveAudit.push({ viewport: viewport.name, route: routeName, renderMs: Math.round(elapsed),
            documentWidth: state.documentWidth, viewportWidth: state.viewportWidth, overflowElements: state.overflowElements });
        } else {
          responsiveAudit.push({ viewport: viewport.name, route: routeName, renderMs: Math.round(elapsed), documentWidth: state.documentWidth });
        }
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileNav = page.locator(".mobile-bottom");
    assert.equal(await mobileNav.isVisible(), true, "phone layout must show the fixed bottom navigation");
    await mobileNav.locator("button").nth(1).click();
    assert.equal(await page.locator("#sidebar").evaluate((el) => el.classList.contains("open")), true,
      "phone menu button must open the sidebar");
    await page.locator("#mobileShade").click({ position: { x: 8, y: 8 } });
    assert.equal(await page.locator("#sidebar").evaluate((el) => el.classList.contains("open")), false,
      "phone backdrop must close the sidebar");

    const performanceAudit = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      const resources = performance.getEntriesByType("resource").map((entry) => ({
        name: entry.name,
        durationMs: Math.round(entry.duration),
        transferSize: entry.transferSize || 0,
        decodedBodySize: entry.decodedBodySize || 0,
      })).sort((a, b) => b.durationMs - a.durationMs);
      return {
        domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd - nav.startTime) : null,
        loadEventMs: nav ? Math.round(nav.loadEventEnd - nav.startTime) : null,
        responseMs: nav ? Math.round(nav.responseEnd - nav.requestStart) : null,
        resourceCount: resources.length,
        largestResources: resources.slice(0, 8),
      };
    });
    process.stdout.write("Priority 5 responsive audit: " + JSON.stringify(responsiveAudit) + "\\n");
    process.stdout.write("Priority 5 performance audit: " + JSON.stringify(performanceAudit) + "\\n");
    const overflowCases = responsiveAudit.filter((item) => item.viewportWidth);
    assert.equal(overflowCases.length, 0, "responsive pages must not overflow: " + JSON.stringify(overflowCases));

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => window.go("dashboard", null));
    assert.equal(await page.evaluate(() => sessionStorage.getItem("EREKON_SESSION_TOKEN")), mockToken, "dedicated Supabase preview origin must persist the login token in this tab");
    await page.evaluate(() => window.go("cetak", null));
    await page.getByRole("button", { name: /Cetak Sekarang/ }).click();
    await page.waitForFunction(() => window.__printCalled === true);
    const printState = await page.evaluate(() => {
      const pages = Array.from(document.querySelectorAll("#print-area .pg"));
      const footer = document.querySelector("#print-area .print-user-footer");
      const checkRows = Array.from(document.querySelectorAll("#print-area tr"))
        .filter((row) => /Akumulasi Amortisasi Aset Tidak Berwujud|Akumulasi Penyusutan Aset Lainnya/.test(row.innerText))
        .map((row) => row.innerText.trim());
      return { count: pages.length, texts: pages.map((p) => p.innerText.trim()), footer: !!footer,
        footerText: footer?.innerText.trim() || "", footerStyle: footer?.getAttribute("style") || "", checkRows };
    });
    assert.equal(printState.count, 10, "BAR must contain one main BA page plus exactly nine appendices");
    assert.ok(printState.texts.every((text) => text.length > 0), "BAR must not contain blank document pages");
    for (const label of ["Saldo Awal", "Saldo Akhir", "Tanah", "Peralatan dan Mesin", "Gedung dan Bangunan", "Jalan, Irigasi dan Jaringan", "Aset Tetap Lainnya", "Konstruksi Dalam Pengerjaan", "Aset Lainnya"]) {
      assert.ok(printState.texts.some((text) => text.includes(label)), "BAR appendix is missing: " + label);
    }
    assert.equal(printState.footer, false, "print footer should remain absent from the generated package");
    assert.equal(printState.footerText, "", "generated package must not include printer identity text");
    assert.equal(printState.footerStyle, "", "generated package must not include a printer footer style");
    assert.equal(printState.checkRows.length, 4, "both accumulated asset rows must remain in Saldo Awal and Saldo Akhir");
    assert.ok(printState.checkRows.every((row) => !/[✓✔☑☐]/.test(row) && !/Sesuai|Tidak Sesuai/.test(row)), "accumulated amortization/depreciation rows must not display checkmarks");
    assert.equal(popupCount, 0, "BAR printing must use the current window and must not open a new tab");
    await page.emulateMedia({ media: "print" });
    const pdfBytes = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    const pdfDocument = await PDFDocument.load(pdfBytes);
    assert.equal(pdfDocument.getPageCount(), 10, "actual generated PDF must contain exactly ten pages: main BA plus nine appendices");
    assert.ok(pdfBytes.length > 10000, "generated BAR PDF must not be empty or truncated");
    assert.ok(fs.readFileSync("script.js", "utf8").includes("key === 'akum_amortisasi_atb'") &&
      fs.readFileSync("script.js", "utf8").includes("key === 'akum_penyusutan_aset_lainnya'"),
      "both accumulated asset keys must suppress checkmarks in the recap builder");
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForFunction(() => document.body.classList.contains("erekon-authenticated"), { timeout: 15000 });
    assert.equal(await page.evaluate(() => sessionStorage.getItem("EREKON_SESSION_TOKEN")), mockToken, "refresh on the dedicated Supabase preview origin must preserve the login token");
    assert.equal(await page.locator("#loginScreen").isVisible(), false, "refresh on the dedicated Supabase preview origin must restore the authenticated app");

    const sessionPage = await browser.newPage();
    const sessionPageErrors = [];
    sessionPage.on("pageerror", (error) => sessionPageErrors.push(error.message));
    const sessionHtml = fs.readFileSync("index.html", "utf8")
      .replace("var SESSION_STORAGE_ORIGIN='https://793-pixel.github.io';", "var SESSION_STORAGE_ORIGIN='https://app.test';")
      .replace("var SESSION_STORAGE_PATH_PREFIX='/e-rekon-bmd/';", "var SESSION_STORAGE_PATH_PREFIX='/';");
    await sessionPage.route("https://app.test/**", async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      const relative = pathname.replace(/^\/+/, "") || "index.html";
      const allowed = new Set(["index.html", "script.js", "style.css", "supabase-api.js", "supabase-config.js",
        "assets/logo-spn.png", "assets/Bukit-Khayangan2.jpg"]);
      if (!allowed.has(relative)) return route.fulfill({ status: 404, body: "Not Found" });
      const contentTypes = { "index.html": "text/html", "script.js": "application/javascript", "style.css": "text/css",
        "supabase-api.js": "application/javascript", "supabase-config.js": "application/javascript",
        "assets/logo-spn.png": "image/png", "assets/Bukit-Khayangan2.jpg": "image/jpeg" };
      const body = relative === "index.html" ? sessionHtml : fs.readFileSync(relative);
      await route.fulfill({ status: 200, contentType: contentTypes[relative], body });
    });
    await sessionPage.route("**/functions/v1/erekon-api", async (route) => {
      const origin = route.request().headers().origin || "https://app.test";
      if (route.request().method() === "OPTIONS") {
        return route.fulfill({ status: 200, headers: {
          "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Vary": "Origin",
        }, body: "ok" });
      }
      const body = route.request().postDataJSON();
      let result;
      if (body.action === "login") result = { ok: true, token: mockToken, user: mockUser, mustChangePassword: false };
      else if (body.action === "keepAlive") result = { ok: true, user: mockUser };
      else if (body.action === "loadApplicationData") result = { data: sampleData, revision: 1, user: mockUser };
      else result = { ok: true };
      await route.fulfill({ status: 200, headers: { "Access-Control-Allow-Origin": origin, "Vary": "Origin" },
        contentType: "application/json", body: JSON.stringify(result) });
    });
    await sessionPage.goto("https://app.test/", { waitUntil: "networkidle" });
    await sessionPage.locator("#authUsername").fill("auditadmin");
    await sessionPage.locator("#authPassword").fill("password-uji");
    await sessionPage.locator("#authSubmit").click();
    await sessionPage.waitForFunction(() => document.body.classList.contains("erekon-authenticated"));
    assert.equal(await sessionPage.evaluate(() => sessionStorage.getItem("EREKON_SESSION_TOKEN")), mockToken,
      "dedicated-origin login should store the tab session token");
    await sessionPage.reload({ waitUntil: "networkidle" });
    await sessionPage.waitForFunction(() => document.body.classList.contains("erekon-authenticated"), { timeout: 15000 });
    assert.equal(await sessionPage.evaluate(() => sessionStorage.getItem("EREKON_SESSION_TOKEN")), mockToken,
      "dedicated-origin refresh should preserve the session token");
    assert.equal(await sessionPage.locator("#loginScreen").isVisible(), false,
      "dedicated-origin refresh should restore the authenticated application");
    assert.deepEqual(sessionPageErrors, [], "dedicated-origin session recovery should not throw runtime errors");
    await sessionPage.close();
    assert.deepEqual(pageErrors, [], "page should not throw runtime JavaScript errors");
    process.stdout.write("OK: same-origin preview, session recovery after refresh, responsive login, and nine-appendix BAR PDF composition passed.\\n");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
