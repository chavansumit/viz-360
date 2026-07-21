import { expect, test } from "@playwright/test";

test("inspect character and environment continuity workspaces", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: /Continue as Sumit/i }).click();

  await expect(page.getByRole("heading", { name: /Think in stories/i })).toBeVisible();
  await page.getByRole("button", { name: "Characters", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Characters" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Aria Vale/i })).toBeVisible();
  await page.getByRole("button", { name: /Aria Vale/i }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Aria Vale" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continuity" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Usage" })).toBeVisible();

  await page.getByLabel("Project workspace tabs").getByRole("button", { name: "Environments", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Environments" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Alpine Valley/i })).toBeVisible();
  await page.getByRole("button", { name: /Alpine Valley/i }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Alpine Valley" })).toBeVisible();
  await expect(page.getByRole("button", { name: "World design" })).toBeVisible();
  await page.getByRole("button", { name: "Usage" }).click();
  await expect(page.getByRole("heading", { name: "Scenes" })).toBeVisible();
});
