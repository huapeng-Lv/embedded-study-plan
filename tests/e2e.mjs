import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.BASE_URL || "http://127.0.0.1:4173";
const browser = await chromium.launch({ headless: true });
const errors = [];

try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await desktop.newPage();
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  await page.goto(base, { waitUntil: "networkidle" });
  await page.screenshot({ path: "/tmp/embed-desktop.png", fullPage: true });

  assert.equal(await page.locator("#dayPanel .task-row").count() > 5, true, "day tasks rendered");
  assert.equal(await page.locator("#calendarGrid [data-date]").count() >= 2, true, "kickoff calendar days rendered");
  await page.locator("#nextMonth").click();
  assert.equal(await page.locator("#calendarGrid [data-date]").count() >= 28, true, "main calendar month rendered");
  await page.locator("#prevMonth").click();
  assert.match(await page.locator("#heroTitle").innerText(), /开营|第|收官/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, "no desktop overflow");

  await page.locator('[data-date="2027-01-04"]').click();
  assert.equal(await page.locator(".task-row.kind-hardware").count(), 1, "Jan 4 breadboard hardware lab rendered");
  assert.match(await page.locator(".task-row.kind-hardware").innerText(), /面包板 LED 限流/);
  await page.locator('[data-date="2027-01-03"]').click();
  assert.match(await page.locator(".rest-note").innerText(), /今天不补课、不写代码、不做测验/);
  assert.equal(await page.locator(".task-row").count(), 0, "rest day has no coding or commute task rows");
  assert.equal(await page.locator(".lecture-entry").count(), 0, "rest day does not push a lecture");
  await page.locator('[data-date="2026-12-30"]').click();

  assert.equal(await page.locator(".lecture-entry").count(), 1, "lecture entry rendered");
  assert.match(await page.locator(".lecture-entry").innerText(), /地铁讲义/);
  await page.locator('[data-action="open-lecture"]').click();
  assert.equal(await page.locator("#lectureReader").getAttribute("aria-hidden"), "false");
  assert.match(await page.locator("#readerTitle").innerText(), /电脑到底怎么运行/);
  assert.match(await page.locator(".lecture-plain").innerText(), /hello\.c.*机器能懂/);
  assert.equal(await page.locator(".lecture-glossary dl > div").count() >= 5, true, "plain-language term cards");
  assert.equal(await page.locator(".lecture-point").count() >= 3, true, "lecture points");
  assert.equal(await page.locator(".lecture-quiz__item").count() >= 2, true, "lecture self-check");
  await page.locator('[data-font="2"]').click();
  assert.equal(await page.locator(".reader__surface").getAttribute("data-font-size"), "2");
  await page.locator("#readerNext").click();
  assert.match(await page.locator("#readerTitle").innerText(), /程序怎样记住并判断数据/);
  assert.equal(await page.locator(".lecture-syntax-item").count(), 3, "day 2 prints syntax broken down line by line");
  assert.match(await page.locator(".lecture-syntax-section").innerText(), /size_t/);
  assert.match(await page.locator(".lecture-syntax-section").innerText(), /%zu/);
  await page.waitForTimeout(250);
  let saved;
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("embed26.state.v1")));
  assert.ok(saved.readings["2026-12-30"]?.updatedAt);
  assert.ok(saved.readings["2026-12-31"]?.updatedAt);
  await page.locator("#readerClose").click();
  assert.equal(await page.locator("#lectureReader").getAttribute("aria-hidden"), "true");

  await page.locator('[data-task-id="2026-12-30:commute:0"]').check({ force: true });
  await page.locator("#reflectionInput").fill("今天完成了工具链检查。真正动手后，我确认了编译报错要按链路定位。");
  await page.waitForTimeout(450);
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("embed26.state.v1")));
  assert.ok(saved.completions["2026-12-30:commute:0"]);
  assert.match(saved.notes["2026-12-30"].text, /工具链/);

  await page.reload({ waitUntil: "networkidle" });
  await page.locator('[data-date="2026-12-30"]').click();
  assert.equal(await page.locator('[data-task-id="2026-12-30:commute:0"]').isChecked(), true, "checkbox persists");
  assert.match(await page.locator("#reflectionInput").inputValue(), /工具链/);

  await page.locator('[data-date="2027-01-02"]').click();
  assert.equal(await page.locator(".test-paper").count(), 1, "Saturday test rendered");
  assert.equal(await page.locator(".test-questions li").count() >= 8, true, "test questions rendered");
  await page.locator("#scoreInput").fill("84");
  await page.locator('[data-action="save-score"]').click();
  await page.waitForTimeout(250);
  saved = await page.evaluate(() => JSON.parse(localStorage.getItem("embed26.state.v1")));
  assert.equal(saved.scores["2027-01-02"].score, 84);

  await page.locator("#settingsBtn").click();
  assert.equal(await page.locator("#settingsModal").getAttribute("aria-hidden"), "false");
  assert.equal(await page.locator("#createVaultForm").count(), 1);
  assert.equal(await page.locator(".archive-card").count(), 4);
  await page.screenshot({ path: "/tmp/embed-settings.png" });
  await page.locator(".modal__close").click();
  await desktop.close();

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true });
  const mobilePage = await mobile.newPage();
  mobilePage.on("pageerror", (error) => errors.push(`mobile pageerror: ${error.message}`));
  await mobilePage.goto(base, { waitUntil: "networkidle" });
  await mobilePage.screenshot({ path: "/tmp/embed-mobile.png", fullPage: true });
  assert.equal(await mobilePage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, "no mobile overflow");
  await mobilePage.locator('[data-date="2026-12-30"]').click();
  await mobilePage.waitForTimeout(350);
  assert.equal(await mobilePage.locator("#dayPanel").evaluate((element) => element.classList.contains("is-open")), true, "mobile sheet opens");
  await mobilePage.locator('[data-action="open-lecture"]').click();
  await mobilePage.waitForTimeout(250);
  assert.equal(await mobilePage.locator("#lectureReader").getAttribute("aria-hidden"), "false");
  const readerBox = await mobilePage.locator(".reader__surface").boundingBox();
  assert.equal(readerBox.width <= 390 && readerBox.height <= 844, true, "mobile reader fits viewport");
  await mobilePage.screenshot({ path: "/tmp/embed-mobile-lecture.png" });
  await mobilePage.locator("#readerClose").click();
  await mobilePage.waitForTimeout(200);
  await mobilePage.locator("#reflectionInput").fill("手机端也可以写下每日感悟，并自动保存在本机。");
  await mobilePage.waitForTimeout(350);
  await mobilePage.screenshot({ path: "/tmp/embed-mobile-sheet.png" });
  saved = await mobilePage.evaluate(() => JSON.parse(localStorage.getItem("embed26.state.v1")));
  assert.match(saved.notes["2026-12-30"].text, /手机端/);
  await mobile.close();

  assert.deepEqual(errors, [], errors.join("\n"));
  console.log(JSON.stringify({ ok: true, desktop: "/tmp/embed-desktop.png", mobile: "/tmp/embed-mobile.png", sheet: "/tmp/embed-mobile-sheet.png", settings: "/tmp/embed-settings.png" }));
} finally {
  await browser.close();
}
