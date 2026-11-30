import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";

function installCashierFixture() {
  const date = "2026-11-30T08:00:00Z";
  let shift = null;
  window.__TAURI_INTERNALS__ = {
    async invoke(command, args) {
      switch (command) {
        case "get_terminal_status":
          return {
            config: {
              terminal_mode: "CLIENT",
              terminal_name: "Kasir 3",
              lan_certificate: "fixture",
              printer: { printer_name: "Printer uji", paper_width: 58 },
            },
            lan_connected: true,
            store_name: "Mudita Mart",
          };
        case "get_active_session":
          return { user: { id: "cashier", username: "kasir3", full_name: "Kasir 3", role: "CASHIER" } };
        case "get_active_shift":
          return shift?.status === "OPEN" ? shift : null;
        case "list_held_bills":
          return [];
        case "open_shift":
          shift = {
            id: "shift-1", terminal_name: "Kasir 3", cashier_id: "cashier",
            cashier_name_snapshot: "Kasir 3", opened_at: date, status: "OPEN",
            opening_float: args.req.opening_float,
          };
          return shift;
        case "close_shift":
          shift = {
            ...shift, closed_at: date, status: "CLOSED", expected_closing_cash: 107000,
            actual_closing_cash: args.req.actual_closing_cash,
            cash_discrepancy: args.req.actual_closing_cash - 107000,
          };
          return shift;
        case "get_shift_x_report":
          return {
            shift, movements: [], store_name: "Mudita Mart", store_address: "", store_phone: "",
            gross_sales: 7000, net_sales: 7000, total_cash_sales: 7000, total_transactions: 1,
            total_discounts: 0, void_count: 0, void_total: 0, total_cash_in: 0,
            total_cash_out: 0, expected_cash: 107000,
          };
        case "print_shift_report":
          return { show_preview_modal: false };
        default:
          throw new Error(`Unexpected IPC command in cashier fixture: ${command}`);
      }
    },
  };
}

async function checkText(locator, label, pseudo = null) {
  await locator.waitFor({ state: "visible" });
  const result = await locator.evaluate((element, pseudo) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const rgba = (css) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = css;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data, (channel) => channel / 255);
    };
    const over = ([r, g, b, alpha], background) =>
      [r, g, b].map((channel, index) => channel * alpha + background[index] * (1 - alpha));
    const luminance = (rgb) => rgb
      .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
      .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);

    const ancestors = [];
    for (let node = element; node; node = node.parentElement) {
      ancestors.unshift(getComputedStyle(node));
    }
    const background = ancestors.reduce((color, style) => over(rgba(style.backgroundColor), color), [1, 1, 1]);
    const style = getComputedStyle(element, pseudo);
    const foreground = rgba(style.color);
    if (pseudo) foreground[3] *= Number(style.opacity);
    const lightness = [luminance(over(foreground, background)), luminance(background)].sort((a, b) => a - b);
    const rect = element.getBoundingClientRect();
    return {
      contrast: (lightness[1] + 0.05) / (lightness[0] + 0.05),
      opaque: ancestors.every((ancestor) => Number(ancestor.opacity) === 1),
      size: parseFloat(style.fontSize),
      onScreen: rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.top >= 0
        && rect.right <= innerWidth && rect.bottom <= innerHeight,
    };
  }, pseudo);
  assert.ok(result.onScreen, `${label} must be visible in the viewport`);
  assert.ok(result.opaque, `${label} must not fade with container opacity`);
  assert.ok(result.size >= 13, `${label} must be at least 13px`);
  assert.ok(result.contrast >= 4.5, `${label} contrast: ${result.contrast.toFixed(2)}:1, expected 4.5:1`);
}

const executablePath = process.env.POS_CHROMIUM_PATH;
assert.ok(executablePath, "Set POS_CHROMIUM_PATH to the Chromium 109 executable");
const server = await preview({
  build: { outDir: process.argv[2] ?? "dist" },
  preview: { host: "127.0.0.1", port: 0 },
});
let browser;
try {
  browser = await chromium.launch({ executablePath });
  assert.match(browser.version(), /^109\./);
  const url = server.resolvedUrls.local[0];

  const cases = [
    { viewport: { width: 1024, height: 680 }, counted: "1000000", discrepancy: "Rp 893.000" },
    { viewport: { width: 1024, height: 680 }, counted: "107000", discrepancy: "Rp 0" },
    { viewport: { width: 1366, height: 768 }, counted: "100000", discrepancy: "-Rp 7.000" },
  ];
  for (const { viewport, counted, discrepancy } of cases) {
    const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => route.request().url().startsWith(url) ? route.continue() : route.abort());
    await page.addInitScript(installCashierFixture);
    await page.goto(url);

    const open = page.getByRole("dialog", { name: "Buka shift kasir" });
    await checkText(open.getByRole("heading"), "Judul buka shift");
    await checkText(open.getByText("Input modal kas awal", { exact: false }), "Petunjuk buka shift");
    const backdrop = await open.evaluate((dialog) => getComputedStyle(dialog, "::backdrop").backgroundColor);
    assert.notEqual(backdrop, "rgba(0, 0, 0, 0)", "Dialog must dim the register behind it");
    await checkText(open.getByRole("button", { name: "Rp 100.000", exact: true }), "Pilihan modal awal");
    await checkText(open.getByPlaceholder("Contoh: Uang pecahan", { exact: false }), "Placeholder catatan buka shift", "::placeholder");
    await open.getByPlaceholder("100.000", { exact: true }).press("Enter");

    await checkText(page.getByText("LAN terhubung", { exact: true }), "Status LAN");
    await checkText(page.getByText("Shift aktif", { exact: true }), "Status shift");
    await checkText(page.getByText("Keranjang kosong"), "Keadaan keranjang kosong");
    await checkText(page.getByText("Pindai barcode dengan pemindai USB", { exact: false }), "Petunjuk keranjang kosong");
    await checkText(page.getByText("Total tagihan", { exact: true }), "Label total tagihan");
    await checkText(page.getByPlaceholder("Nama, SKU, atau barcode"), "Placeholder pencarian barang", "::placeholder");
    for (const label of ["Tahan", "Bayar tunai", "Uang pas"]) {
      const button = page.getByRole("button", { name: new RegExp(label) });
      assert.ok(await button.isDisabled(), `${label} must be disabled with an empty cart`);
      await checkText(button.getByText(label, { exact: true }), `${label} saat nonaktif`);
    }

    await page.getByRole("button", { name: /Mutasi Kas/ }).click();
    const movement = page.getByRole("dialog", { name: "Mutasi kas" });
    await checkText(movement.getByRole("heading"), "Judul mutasi kas");
    await checkText(movement.getByRole("button", { name: "Kas Masuk (IN)" }), "Pilihan kas masuk");
    await checkText(movement.getByRole("button", { name: /Simpan Kas Masuk/ }), "Tombol simpan kas masuk");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Tutup shift (Z)" }).click();
    const close = page.getByRole("dialog", { name: "Tutup shift kasir" });
    await checkText(close.getByRole("heading"), "Judul tutup shift");
    await checkText(close.getByText("Rekap kas fisik laci", { exact: false }), "Petunjuk tutup shift");
    await checkText(close.getByPlaceholder("Contoh: Tutup shift", { exact: false }), "Placeholder catatan tutup shift", "::placeholder");
    assert.equal(await close.getByText("Kas Sistem Diharapkan").count(), 0, "Blind Close must hide expected cash");
    const actualCash = close.getByPlaceholder("0", { exact: true });
    await actualCash.fill(counted);
    await actualCash.press("Enter");
    await checkText(close.getByText("Shift Berhasil Ditutup!"), "Konfirmasi tutup shift");
    await checkText(close.getByText(discrepancy, { exact: true }), `Nominal selisih kas (${discrepancy})`);
    await close.getByRole("button", { name: "Lihat / Cetak Ulang Z-Report" }).click();
    const report = page.getByRole("dialog", { name: "Pratinjau laporan shift" });
    await checkText(report.getByRole("heading"), "Judul pratinjau laporan shift");
    await checkText(report.getByText("58mm • 32 Kolom"), "Ukuran kertas laporan shift");
    assert.deepEqual(errors, [], "Cashier flow must not throw in the browser");
    console.log(`Chromium ${browser.version()}: POS ${viewport.width}×${viewport.height}, ${discrepancy} discrepancy passed.`);
    await page.close();
  }
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}
