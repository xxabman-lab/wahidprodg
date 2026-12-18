# WAHID PRO DG — Permanent 7-Step Auto-Deploy & Auto-Install Pipeline

ALWAYS execute every single step below automatically after EVERY future code update in `F:\gbt\wahidprodg-android_backup_20261024` WITHOUT asking the user for confirmation (using Windows PowerShell 5.1 syntax: `;` and `$LASTEXITCODE`, never `&&` or `||`):

1. **Step 1 (Fast Verification):**
   Verify ALL JavaScript files (backend + `www/*.js` + `www/js/*.js`) cleanly with `node --check` (must pass with **0 syntax errors**). NEVER stall on slow browser subagent loops.

2. **Step 2 (Sync & Live Cloud Deploy):**
   ```powershell
   npx cap sync
   npx @railway/cli up --service wahidprodg --detach
   ```

3. **Step 3 (Build Android APK):**
   ```powershell
   cd android
   .\gradlew.bat assembleDebug
   cd ..
   ```

4. **Step 4 (Auto-Install via USB ADB if Phone Connected):**
   Check `adb devices`; if an Android device is connected via USB (`device` state), automatically install/update over the existing app:
   ```powershell
   adb install -r "android\app\build\outputs\apk\debug\app-debug.apk"
   ```

5. **Step 5 (Push to GitHub & Trigger iOS IPA Build):**
   ```powershell
   git add .
   git commit -m "<descriptive release message>"
   git push origin main
   ```
   (Automatically triggers `.github/workflows/build-ios-ipa.yml` on GitHub Actions.)

6. **Step 6 (Auto-Open Install Targets):**
   Automatically open BOTH the APK output folder in Windows Explorer AND the GitHub Actions iOS IPA tab:
   ```powershell
   Start-Process explorer.exe (Resolve-Path "android\app\build\outputs\apk\debug").Path
   Start-Process "https://github.com/xxabman-lab/wahidprodg/actions"
   ```

7. **Step 7 (Mandatory Final Arabic Delivery & Install Report):**
   Always end every completed task with the exact Railway status, APK path, USB ADB install status (if connected), GitHub push commit, and this exact installation guide:
   > التثبيت: أرسل ملف app-debug.apk الجديد إلى هاتفك الأندرويد وثبّته فوق النسخة السابقة، أو نزّل نسخة الآيفون (IPA) من تبويب Actions في GitHub: https://github.com/xxabman-lab/wahidprodg/actions
