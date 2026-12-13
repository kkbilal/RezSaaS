import assert from "node:assert/strict";
import test from "node:test";

import { formatMoney } from "./money.ts";

// Intl bazi ortamlarda bosluk yerine NBSP/NNBSP uretir; karsilastirma icin normalize edilir.
function plain(value: string): string {
  return value.replace(/[  ]/g, " ");
}

test("kesirli tutar her zaman 2 hane gosterilir", () => {
  assert.equal(plain(formatMoney(650.5, "TRY")), "₺650,50");
  assert.equal(plain(formatMoney(450.05, "TRY")), "₺450,05");
});

test("tam tutar kompakt kalir", () => {
  assert.equal(plain(formatMoney(750, "TRY")), "₺750");
  assert.equal(plain(formatMoney(1250, "TRY")), "₺1.250");
});

test("kurus altinda kalan yuvarlama tam tutari kesirli gostermez", () => {
  assert.equal(plain(formatMoney(750.001, "TRY")), "₺750");
});

test("gecersiz para birimi fallback ayni kesir kuralini izler", () => {
  assert.equal(formatMoney(400, "XX"), "400 XX");
  assert.equal(formatMoney(650.5, "XX"), "650,50 XX");
});

test("bos tutar etiket doner", () => {
  assert.equal(formatMoney(null), "Fiyat bilgisi yok");
  assert.equal(formatMoney(undefined, "TRY", "Fiyat yok"), "Fiyat yok");
});
