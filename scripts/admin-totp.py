"""Platform admin (e2e-smoke-admin@rezsaas.test) icin guncel TOTP kodunu basar.

Kullanim:  python scripts/admin-totp.py

Secret, E2E kosusunun sakladigi durum dosyasindan okunur
(artifacts/local/e2e-smoke-state.json). TOTP mantigi e2e-smoke.py'den
import edilir -- iki ayri implementasyonun sessizce ayrismasi istenmez.
"""
import importlib.util
import json
import os
import time

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE_PATH = os.path.join(REPO_ROOT, "artifacts", "local", "e2e-smoke-state.json")
ADMIN_EMAIL = "e2e-smoke-admin@rezsaas.test"

spec = importlib.util.spec_from_file_location(
    "smoke", os.path.join(REPO_ROOT, "scripts", "e2e-smoke.py"))
smoke = importlib.util.module_from_spec(spec)
try:
    spec.loader.exec_module(smoke)
except SystemExit:
    pass  # arguman isteyen main()'i degil, sadece totp() fonksiyonunu istiyoruz

with open(STATE_PATH, encoding="utf-8") as handle:
    state = json.load(handle)

secret = state.get(ADMIN_EMAIL)
if not secret:
    raise SystemExit(
        f"'{ADMIN_EMAIL}' icin TOTP anahtari yok ({STATE_PATH}). "
        "Bir kez 'python scripts/e2e-smoke.py' kosturmak anahtari yeniden saklar.")

remaining = 30 - (int(time.time()) % 30)
print(f"{ADMIN_EMAIL}")
print(f"  kod     : {smoke.totp(secret)}  (kalan {remaining} sn)")
print(f"  sonraki : {smoke.totp(secret, at=time.time() + 30)}")
