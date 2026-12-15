import { test, expect, type Page } from "@playwright/test";
import { rmSync } from "node:fs";
test.beforeAll(() => {
  for (const suffix of ["", "-wal", "-shm"])
    rmSync(".demo/test.sqlite" + suffix, { force: true });
});
async function resident(page: Page, name: string) {
  await page.locator(".headEnd .identity").click();
  await page.locator(".switchRow").filter({ hasText: name }).click();
  await expect(page.locator(".headEnd .identity")).toContainText(name);
}
async function open(page: Page, title: string) {
  await page.getByRole("button", { name: title, exact: true }).click();
}
async function close(page: Page) {
  await page.getByRole("button", { name: "Close dialog" }).click();
}
test("phone and desktop feed, scope and seat pledges", async ({ page }) => {
  for (const width of [360, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "The bulletin" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await open(page, "View event");
    await open(page, "Pledge a seat");
    await open(page, "Withdraw pledge");
    await expect(
      page.getByRole("button", { name: "Pledge a seat" }),
    ).toBeVisible();
    await close(page);
    await page.getByLabel("Feed audience").selectOption("3");
    await expect(
      page.getByRole("button", {
        name: "Could I borrow a cordless drill?",
        exact: true,
      }),
    ).toBeVisible();
  }
});
test("borrower and lender accept a private agreement", async ({ page }) => {
  await page.goto("/");
  const drill = "Could I borrow a cordless drill?";
  await open(page, drill);
  await page
    .getByLabel("Terms and availability")
    .fill("Return by Sunday, lobby pickup");
  await open(page, "Offer a loan");
  await expect(page.getByText("Offer sent", { exact: true })).toBeVisible();
  await close(page);
  await resident(page, "Demo Borrower");
  await open(page, drill);
  await open(page, "Accept offer");
  await expect(
    page.getByRole("heading", { name: "Private agreement" }),
  ).toBeVisible();
  await close(page);
  await resident(page, "Demo Lender");
  await open(page, drill);
  await page.getByLabel("Private handoff or start details").fill("Lobby");
  await open(page, "Start agreement");
  await expect(page.getByText("Handoff · Lobby")).toBeVisible();
});
test("quote a shelf job and accept as the customer", async ({ page }) => {
  await page.goto("/");
  await resident(page, "Demo Maker");
  const job = "A hand fitting two shelves";
  await open(page, job);
  await page
    .getByLabel("Terms and availability")
    .fill("Two shelves, labor included");
  await page.getByLabel("Quoted price (PLN)").fill("80");
  await open(page, "Send quote");
  await expect(page.getByText("Offer sent", { exact: true })).toBeVisible();
  await close(page);
  await resident(page, "Demo Customer");
  await open(page, job);
  await open(page, "Accept offer");
  await expect(
    page.getByRole("heading", { name: "Private agreement" }),
  ).toBeVisible();
});
