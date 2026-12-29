import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.BASE_URL || "http://127.0.0.1:4173";
const browser = await chromium.launch({ headless: true });
const uploads = [];
let remoteBody = null;

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.route("https://kvdb.io/**", async (route) => {
    const request = route.request();
    const url = request.url();
    if (url === "https://kvdb.io/" && request.method() === "POST") {
      await route.fulfill({ status: 201, contentType: "text/plain", body: "mockBucket1234567890" });
      return;
    }
    if (url.endsWith("/state") && request.method() === "GET") {
      await route.fulfill({
        status: remoteBody ? 200 : 404,
        contentType: "application/json",
        body: remoteBody || "Not Found",
      });
      return;
    }
    if (url.endsWith("/state") && request.method() === "PUT") {
      remoteBody = request.postData() || "";
      uploads.push(remoteBody);
      await route.fulfill({ status: 200, contentType: "text/plain", body: "OK" });
      return;
    }
    await route.abort();
  });

  await page.goto(base, { waitUntil: "networkidle" });
  await page.locator("#settingsBtn").click();
  await page.locator("#vaultEmail").fill("tester@example.com");
  await page.locator("#createVaultForm button[type=submit]").click();
  await page.waitForSelector("#vaultCode");
  const code = await page.locator("#vaultCode").innerText();
  assert.match(code, /^EMB1\.mockBucket1234567890\.[A-Za-z0-9_-]{43}$/);
  assert.match(await page.locator(".sync-current").innerText(), /等待邮箱验证/);

  await page.locator('[data-sync-action="sync-now"]').click();
  await page.waitForFunction(() => document.querySelector("#sidebarSyncText").textContent.includes("已加密同步"));
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].includes("今天"), false, "remote payload must not contain plaintext");
  const envelope = JSON.parse(uploads[0]);
  assert.equal(envelope.v, 1);
  assert.ok(envelope.iv && envelope.data);

  await page.locator(".modal__close").click();
  await page.locator("#reflectionInput").fill("加密同步测试：感悟不会以明文上传。");
  await page.waitForTimeout(3000);
  assert.equal(uploads.length >= 2, true, "debounced cloud sync should run after edits");
  assert.equal(uploads.at(-1).includes("感悟"), false, "updated remote payload must stay encrypted");
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ok: true, encryptedUploads: uploads.length }));
} finally {
  await browser.close();
}
