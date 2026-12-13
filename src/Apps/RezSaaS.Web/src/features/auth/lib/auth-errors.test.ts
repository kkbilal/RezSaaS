import assert from "node:assert/strict";
import test from "node:test";

import {
  getIdentityErrorMessages,
  getLoginFailure,
  getUnmetPasswordRules,
  RATE_LIMIT_COPY
} from "./auth-errors.ts";

test("parola kuralları backend politikasıyla aynı", () => {
  assert.deepEqual(
    getUnmetPasswordRules("benimguzelsifrem").map((rule) => rule.id),
    ["upper", "digit", "symbol"]
  );
  assert.deepEqual(getUnmetPasswordRules("Güçlü-Parola-2026"), []);
  assert.deepEqual(
    getUnmetPasswordRules("Aa1!").map((rule) => rule.id),
    ["length"]
  );
  assert.ok(getUnmetPasswordRules("aaaaaaaaaaaa").some((rule) => rule.id === "unique"));
});

test("Identity hata kodları Türkçe metne çevrilir", () => {
  const messages = getIdentityErrorMessages(
    400,
    { errors: { PasswordRequiresDigit: ["x"], DuplicateUserName: ["y"], DuplicateEmail: ["z"] } },
    "fallback"
  );
  assert.equal(messages.length, 2);
  assert.ok(messages[0]?.includes("rakam"));
  assert.deepEqual(getIdentityErrorMessages(400, { errors: { Unknown: ["x"] } }, "fallback"), [
    "fallback"
  ]);
  assert.deepEqual(getIdentityErrorMessages(429, null, "fallback"), [RATE_LIMIT_COPY]);
});

test("giriş problem detail'ı ayrıştırılır", () => {
  assert.equal(getLoginFailure(401, { detail: "Lockedout" }, false).kind, "lockedOut");
  assert.equal(getLoginFailure(401, { detail: "LockedOut" }, false).kind, "lockedOut");
  assert.equal(getLoginFailure(401, { detail: "NotAllowed" }, false).kind, "notAllowed");
  assert.equal(
    getLoginFailure(401, { detail: "RequiresTwoFactor" }, false).kind,
    "requiresTwoFactor"
  );
  assert.equal(getLoginFailure(401, { detail: "Failed" }, false).kind, "invalidCredentials");
  assert.equal(getLoginFailure(429, null, false).kind, "rateLimited");
  assert.equal(getLoginFailure(500, null, false).kind, "unknown");
});
