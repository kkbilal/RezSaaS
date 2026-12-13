# RezSaaS API'yi dogru SDK ile calistirir.
#
# Neden gerekli: global.json SDK 10.0.300 pinliyor (docs/14; degistirme). Sistem
# dotnet'i 10.0.102 -> "compatible SDK not found" hatasi. Dogru SDK ~/.dotnet'te.
# PATH degisikligi SADECE bu oturum icindir: sirket projeleri sistem dotnet'inden
# 8.x/9.x SDK'lari bulmaya devam eder, kalici PATH'e dokunulmaz.
#
# Kullanim:  .\run-api.ps1          (http://localhost:5252, Swagger acilir)
$env:DOTNET_ROOT = "$HOME\.dotnet"
$env:PATH = "$HOME\.dotnet;$env:PATH"
dotnet run --project "$PSScriptRoot\src\Apps\RezSaaS.Api" @args
