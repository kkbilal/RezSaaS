import assert from "node:assert/strict";
import test from "node:test";

import {
  AUTH_INVALID_REQUEST_COPY,
  getIdentityErrorMessages,
  getLoginFailure,
  getUnmetPasswordRules,
  INVALID_REQUEST_BODY_COPY,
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

test("AUTH_INVALID_REQUEST alan bazlı Türkçe metne çevrilir", () => {
  const messages = getIdentityErrorMessages(
    400,
    { errorCode: "AUTH_INVALID_REQUEST", errors: { Email: ["x"], Password: ["y"] } },
    "fallback"
  );
  assert.equal(messages.length, 2);
  assert.ok(messages[0]?.includes("E-posta"));
  assert.ok(messages[1]?.includes("Parola"));
  assert.deepEqual(
    getIdentityErrorMessages(400, { errorCode: "AUTH_INVALID_REQUEST", errors: { Foo: ["x"] } }, "fallback"),
    [AUTH_INVALID_REQUEST_COPY]
  );
  assert.deepEqual(
    getIdentityErrorMessages(400, { errorCode: "INVALID_REQUEST_BODY" }, "fallback"),
    [INVALID_REQUEST_BODY_COPY]
  );
});

test("girişte 400 doğrulama hataları invalidRequest olur", () => {
  const failure = getLoginFailure(
    400,
    { errorCode: "AUTH_INVALID_REQUEST", errors: { Email: ["x"] } },
    false
  );
  assert.equal(failure.kind, "invalidRequest");
  assert.ok(failure.message.includes("E-posta"));
  assert.equal(
    getLoginFailure(400, { errorCode: "INVALID_REQUEST_BODY" }, false).message,
    INVALID_REQUEST_BODY_COPY
  );
  assert.equal(getLoginFailure(400, null, false).kind, "unknown");
});
