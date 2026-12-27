/**
 * Smoke suite: the app boots on a fresh browser, the seeded root card renders with its children,
 * and the example type (src/types/counter.ts) can be added from the root's Plus menu and counts
 * on its full view; the open card's link names the workspace (`#/w/<workspace>/c/<card>`) and a
 * reload keeps the card and its data; New workspace adds a workspace and opens it, and switching
 * back reopens the first one on its open card. No console errors along the way.
 */
import { BASE_URL, captureConsole, createReporter, launch, settleStage } from "./lib.mjs";

const R = createReporter("smoke");
const browser = await launch();
const log = [];
try {
  const page = await browser.newPage();
  captureConsole(page, log);
  const header = page.locator("main > header");
  const tiles = page.locator("main article[data-chlorofil-card]");

  await R.check("S1 the app boots and shows the stage", async () => {
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await settleStage(page);
    return true;
  });

  await R.check("S2 the root card renders the seed", async () => {
    const title = await header.getByText("My workspace", { exact: true }).count();
    const texts = await tiles.allInnerTexts();
    const seeded = ["Welcome", "Cups of coffee", "Ideas", "Trash"];
    return {
      ok: title > 0 && seeded.every((t) => texts.some((text) => text.includes(t))),
      detail: `${texts.length} tiles`,
    };
  });

  let id = null;
  await R.check("S3 Plus adds a counter, titled on the spot", async () => {
    const before = await tiles.count();
    await header.getByRole("button", { name: "Add card" }).click();
    await page
      .getByRole("menu", { name: "Add card" })
      .getByRole("menuitem", { name: "Counter" })
      .click();
    const title = page.getByRole("textbox", { name: "Card title" });
    await title.waitFor({ timeout: 5000 });
    const suggested = await title.inputValue();
    await title.press("Enter");
    const tile = tiles.nth(before);
    id = await tile.getAttribute("data-chlorofil-card");
    const text = await tile.innerText();
    return {
      ok: suggested === "New counter" && text.includes("New counter") && text.includes("0"),
      detail: `${before} → ${await tiles.count()} tiles; title "${suggested}"`,
    };
  });

  await R.check("S4 the counter's full view counts", async () => {
    await page
      .locator(`main article[data-chlorofil-card="${id}"]`)
      .getByRole("button", { name: "Open", exact: true })
      .click();
    await page.locator(`main[data-chlorofil-card="${id}"]`).waitFor({ timeout: 5000 });
    const add = page.getByRole("button", { name: "Add one" });
    await add.click();
    await add.click();
    const text = await page.locator('main output[aria-label="Count"]').innerText();
    return { ok: text === "2", detail: `count ${text}` };
  });

  let workspace = null;
  await R.check("S6 the open card's link names its workspace", async () => {
    const hash = new URL(page.url()).hash;
    workspace = /^#\/w\/([^/]+)\/c\//.exec(hash)?.[1] ?? null;
    return { ok: workspace !== null && hash === `#/w/${workspace}/c/${id}`, detail: hash };
  });

  await R.check("S7 a reload keeps the open card and its count", async () => {
    await page.reload({ waitUntil: "networkidle" });
    await page.locator(`main[data-chlorofil-card="${id}"]`).waitFor({ timeout: 15000 });
    const text = await page.locator('main output[aria-label="Count"]').innerText();
    return { ok: text === "2", detail: `count ${text}` };
  });

  await R.check(
    "S8 New workspace adds one and opens it; switching back reopens the counter",
    async () => {
      const menu = page.locator("[data-workspace-menu-button]").first();
      await menu.click();
      await page.getByRole("menuitem", { name: /^New workspace/ }).click();
      const title = page.getByPlaceholder("Workspace title");
      await title.fill("Second");
      await title.press("Enter");
      await page.waitForURL((url) => !url.hash.startsWith(`#/w/${workspace}`), { timeout: 5000 });
      const second = /^#\/w\/([^/]+)/.exec(new URL(page.url()).hash)?.[1] ?? null;
      await page.keyboard.press("Escape");
      const shown = await header.getByText("Second", { exact: true }).count();
      await menu.click();
      await page.getByRole("menuitemradio", { name: "My workspace" }).click();
      await page.waitForURL((url) => url.hash.startsWith(`#/w/${workspace}`), { timeout: 5000 });
      await page.locator(`main[data-chlorofil-card="${id}"]`).waitFor({ timeout: 15000 });
      const count = await page.locator('main output[aria-label="Count"]').innerText();
      return {
        ok: second !== null && second !== workspace && shown > 0 && count === "2",
        detail: `second ${second}; header ${shown}; back home the counter shows ${count}`,
      };
    },
  );

  R.record("S5 no console errors", log.length === 0, log.join(" | ").slice(0, 500));
} finally {
  await browser.close();
  R.finish();
}
