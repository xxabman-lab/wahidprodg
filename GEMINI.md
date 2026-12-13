# WahidProDG Permanent Release & Deployment Pipeline

After completing and verifying any update to **WahidProDG** in this workspace, automatically execute the full deployment and build pipeline below in the terminal without asking for confirmation first.

## Pre-Step (When `www/` Changes)
Sync updated web assets into the native Capacitor projects before building:
```powershell
npx cap copy android
npx cap copy ios
```

## Mandatory 4-Step Deployment & Build Pipeline
Run all four steps in order from the project root (`F:\gbt\wahidprodg-android_backup_20261024`):

1. **Deploy live to Railway:**
   ```powershell
   npx @railway/cli up --service wahidprodg --detach
   ```
2. **Build updated Android APK:**
   ```powershell
   cd android && .\gradlew.bat assembleDebug && cd ..
   ```
3. **Commit and push to GitHub (triggers iOS IPA build via `.github/workflows/build-ios-ipa.yml`):**
   ```powershell
   git add . && git commit -m "<concise summary of the release/update>" && git push origin main
   ```
4. **Open the generated APK folder in Windows Explorer:**
   ```powershell
   explorer "android\app\build\outputs\apk\debug"
   ```

## Verification Requirements
- Confirm Railway upload exits with code `0` and report the deployment URL.
- Confirm Gradle finishes with `BUILD SUCCESSFUL` and `android\app\build\outputs\apk\debug\app-debug.apk` is updated.
- Confirm `git push origin main` succeeds and report the commit SHA.
- Confirm Windows Explorer opens `android\app\build\outputs\apk\debug`.
