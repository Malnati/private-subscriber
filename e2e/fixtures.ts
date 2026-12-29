import { test as base, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
export { expect };

export const test = base.extend({
  page: async ({ page }, use, info) => {
    await use(page);
    if (!page.isClosed() && info.status !== info.expectedStatus) {
      await page.screenshot({
        path:
          "output/playwright/failure-" +
          info.project.name +
          "-" +
          info.testId +
          ".png",
        mask: [
          page.locator(
            "input,textarea,.account,.reveal,.mobile-test code,[role=alert],[role=status]",
          ),
        ],
        timeout: 5000,
      });
    }
  },
  context: async ({ context, baseURL }, use) => {
    const unexpected: string[] = [];
    const origin = new URL(baseURL!).origin;
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin && url.pathname.startsWith("/notifications/"))
        return route.continue();
      unexpected.push("external request");
      return route.abort();
    });
    await context.routeWebSocket("**/*", (socket) => {
      unexpected.push("websocket");
      void socket.close();
    });
    context.on("console", (msg) => {
      if (
        /test-only|synthetic-mobile|fake-pass|Bearer |synthetic-login/.test(
          msg.text(),
        )
      )
        unexpected.push("credential logged");
    });
    await use(context);
    expect(unexpected).toEqual([]);
  },
});
export async function accessible(page: Page) {
  // Measure the rendered colors after the form and alert fade in.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(
      document.getAnimations().map((effect) => effect.finished),
    );
  });
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations
      .filter((v) => ["serious", "critical"].includes(v.impact ?? ""))
      .map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
  ).toEqual([]);
}

export async function simulatePasskey(page: Page) {
  await page.addInitScript(() => {
    const respond = async () => ({
      id: "c3lu",
      rawId: new Uint8Array([1, 2]).buffer,
      type: "public-key",
      response: { clientDataJSON: new Uint8Array([1, 2]).buffer },
    });
    Object.defineProperty(navigator, "credentials", {
      value: { get: respond, create: respond },
      configurable: true,
    });
  });
  await page.route("**/api/v1/auth/begin", (r) => {
    const host = new URL(r.request().url()).hostname;
    return r.fulfill({
      json: {
        id: "start",
        options: {
          rpId: host,
          rp: { id: host },
          user: { id: "YQ" },
          challenge: "YQ",
        },
      },
    });
  });
  await page.route("**/api/v1/auth/logout", (r) =>
    r.fulfill({ json: { ok: true } }),
  );
}
