import { expect, type Page } from "@playwright/test";
import jsQR from "jsqr";
export async function checkQR(
  page: Page,
  expected = new URL("/notifications/#instalar-ntfy", page.url()).href,
) {
  const qr = page.getByRole("img", {
    name: expected.includes("/notifications/push/")
      ? /QR Code para assinar/
      : /QR Code para o guia/,
  });
  await expect(qr).toBeVisible();
  const { pixels, width, height } = await qr.evaluate(
    (canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const pixels = Array.from(
        canvas.getContext("2d")!.getImageData(0, 0, width, height).data,
      );
      return { pixels, width, height };
    },
  );
  expect(jsQR(new Uint8ClampedArray(pixels), width, height)?.data).toBe(
    expected,
  );
}
