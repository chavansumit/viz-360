import { expect, test } from "@playwright/test";

test("switch projects and traverse the nested editor workflow", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: /Continue as Sumit/i }).click();
  await expect(page.getByRole("heading", { name: /Think in stories/i })).toBeVisible();

  await expect(page.getByRole("button", { name: /Recent projects/i })).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: /Recent projects/i }).click();
  await expect(page.getByRole("button", { name: /Recent projects/i })).toHaveAttribute("aria-expanded", "true");

  await page.getByRole("combobox", { name: "Current project" }).selectOption("prj_neon");
  await expect(page.getByRole("heading", { name: "Start with your story" })).toBeVisible();
  await page.getByRole("combobox", { name: "Current project" }).selectOption("prj_explorer");
  await expect(page.getByRole("heading", { name: "The Last Explorer" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Project preview player" })).toBeVisible();
  // Project data is editable, so assert the hierarchy is populated rather than
  // coupling navigation coverage to a seeded shot count.
  await expect(page.getByLabel("Project nested timeline").getByRole("button").first()).toBeVisible();

  await page.getByRole("button", { name: "Open scene" }).first().click();
  await expect(page.getByRole("heading", { name: /01 The Departure/i })).toBeVisible();
  await expect(page.getByLabel("Media library")).toBeVisible();
  await page.getByRole("button", { name: "Open", exact: true }).nth(1).click();
  await expect(page.getByRole("heading", { level: 1, name: /The Arrival/i })).toBeVisible();
  await expect(page.getByText(/Drop media/i).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /starts at/i }).first()).toBeVisible();
});
