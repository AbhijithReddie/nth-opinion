import { expect, test } from "@playwright/test";

test("a visited room can play and finish a demo offline", async ({ browser, baseURL }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "Service worker regression is covered in desktop Chromium");
  const context = await browser.newContext({ baseURL, serviceWorkers: "allow" });
  try {
    const page = await context.newPage();
    await page.goto("/rooms/group-chat?demo=1");
    const controls = page.getByRole("region", { name: "Replay controls" });
    await expect(controls).toBeVisible();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.reload();
    await expect(controls).toBeVisible();

    await context.setOffline(true);
    await page.reload();
    await controls.getByRole("button", { name: "Skip to end" }).click();
    await expect(controls).toContainText("finished");
  } finally {
    await context.close();
  }
});
