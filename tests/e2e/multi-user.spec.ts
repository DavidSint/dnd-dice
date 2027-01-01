import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { changeName, getRollHistory, getRollTotal, joinGame } from "../utils";

test.describe("Multi-User Interactions", () => {
  test("User B should see User A's roll", async ({ browser }) => {
    const gameId = randomUUID();

    const contextA = await browser.newContext();
    const pageA = await contextA.newPage();
    const userAName = "User A";
    await joinGame(pageA, gameId);
    await changeName(pageA, userAName);

    const contextB = await browser.newContext();
    const pageB = await contextB.newPage();
    const userBName = "User B";
    await joinGame(pageB, gameId);
    await changeName(pageB, userBName);

    await expect(pageA.getByTestId("peer-count")).toHaveText("2 online", { timeout: 20_000 });
    await expect(pageB.getByTestId("peer-count")).toHaveText("2 online", { timeout: 20_000 });

    const d20A = pageA.getByTestId("D20");
    await d20A.click();
    await pageA.getByTestId("roll").click();

    await expect(pageA.getByTestId("roll-result-total")).toBeVisible({ timeout: 10_000 });
    await expect(pageB.getByTestId("roll-result-total")).toBeVisible({ timeout: 10_000 });

    const pageATotal = await getRollTotal(pageA);
    const pageBTotal = await getRollTotal(pageB);
    expect(pageATotal).toBe(pageBTotal);

    const historyB = await getRollHistory(pageB);
    const rollMatch = historyB?.match(/(.+): \d+ \+ 0 \((\d+)\)/);
    expect(rollMatch?.[1]).toBe("User A");
    const total = parseInt(rollMatch?.[2] ?? "0", 10);
    expect(total).toBeGreaterThanOrEqual(1);
    expect(total).toBeLessThanOrEqual(20);
    expect(total).toBe(pageATotal);

    await contextA.close();
    await contextB.close();
  });
});
