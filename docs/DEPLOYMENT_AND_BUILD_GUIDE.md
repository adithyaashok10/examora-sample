# Examora Cross-Platform Production Deployment & Build Documentation

This guide covers end-to-end installation, local development, API configuration, platform release builds (**Android, Windows, iOS, macOS, Linux**), and production **FastAPI** backend deployment for **Examora**.

---

## 1. Flutter Installation Guide

1. Install **Flutter SDK (Stable 3.38+ / Dart 3.10+)**:
   - Windows/macOS/Linux: <https://docs.flutter.dev/get-started/install>
   - Add `flutter/bin` to your system `PATH`.
2. Verify platform toolchains:
   ```bash
   flutter doctor -v
   ```
3. Platform SDK prerequisites:
   - **Android:** Android Studio + Android SDK (compileSdk/targetSdk from Flutter template) + JDK 17 + accept SDK licenses (`flutter doctor --android-licenses`).
   - **Windows Desktop:** Visual Studio 2022/2026 ("Desktop development with C++" workload + Windows 10/11 SDK), **Windows Developer Mode** enabled for plugin symlink support (`start ms-settings:developers`), and **`nuget.exe`** on `PATH` for `flutter_tts` (`winget install Microsoft.NuGet`).
   - **iOS / macOS (Apple Silicon / Intel Mac required):** Xcode 15+, CocoaPods (`gem install cocoapods` or Homebrew), Apple Developer account for signing.
   - **Linux Desktop (Ubuntu/Debian Linux required):**
     ```bash
     sudo apt-get install clang cmake ninja-build pkg-config libgtk-3-dev liblzma-dev libsecret-1-dev libjsoncpp-dev libsqlite3-dev
     ```

---

## 2. Development Setup Guide

### Clone & Fetch Packages
```bash
git clone https://github.com/adithyaashok10/examora-sample.git
cd Examora/examora_app
flutter pub get
```

### Run Automated Checks
```bash
flutter analyze
flutter test
```

### Run on Development Targets
```bash
# Windows / macOS / Linux Desktop (uses http://localhost:8000/api)
flutter run -d windows
flutter run -d macos
flutter run -d linux

# Android Emulator (uses http://10.0.2.2:8000/api automatically)
flutter run -d android

# Physical Android / iOS Device over Wi-Fi LAN
flutter run --dart-define=EXAMORA_ENV=dev --dart-define=EXAMORA_LAN_HOST=192.168.1.42
```

---

## 3. Backend Setup Guide (Python / FastAPI)

### Prerequisites
- Python `3.11+`
- **Tesseract OCR** binary + English `eng.traineddata` (`TESSDATA_PREFIX` configured if non-standard).
- Optional PostgreSQL `15+` for production (`psycopg2-binary` driver).

### Local Backend Startup
```bash
cd Examora
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

### Run Backend Test Suite
```bash
python -m pytest -q tests/backend/
```

---

## 4. API Configuration Guide

`examora_app/lib/core/config/env_config.dart` resolves endpoints dynamically at compile time (`--dart-define`) and runtime (persisted server override in Settings screen):

| Build Flag / Preset | Effective Base URL | Notes |
| :--- | :--- | :--- |
| Default (`EXAMORA_ENV=dev`, Desktop / iOS Simulator) | `http://localhost:8000/api` | Local loopback |
| Default (`EXAMORA_ENV=dev`, Android) | `http://10.0.2.2:8000/api` | Android emulator host bridge; never hardcodes `localhost` |
| `--dart-define=EXAMORA_LAN_HOST=<IP>` | `http://<IP>:8000/api` | Physical Android/iOS devices on same Wi-Fi |
| `--dart-define=EXAMORA_ENV=staging` | `https://staging-api.examora.edu/api` | Pre-production HTTPS |
| `--dart-define=EXAMORA_ENV=prod` | `https://api.examora.edu/api` | Production HTTPS default |
| `--dart-define=EXAMORA_ENV=prod --dart-define=EXAMORA_API_URL=https://exams.yourdomain.edu/api` | Custom HTTPS endpoint | Recommended for institutional self-hosting |

> In release builds, Android (`android:usesCleartextTraffic="false"`) and iOS App Transport Security enforce **HTTPS** for remote servers. Local HTTP is permitted only in debug builds / `NSAllowsLocalNetworking`.

---

## 5. Android Build Guide (`com.examora.app`)

### Configured Settings
- **Application ID:** `com.examora.app` (`android/app/build.gradle.kts`)
- **App Name:** `Examora` (`android/app/src/main/AndroidManifest.xml`)
- **Launcher Icons:** Generated across `mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher.png`
- **Splash Screen:** Branded `#0F172A` background + centered `drawable-nodpi/splash_logo.png`
- **Network Security:** Cleartext HTTP blocked in release (`usesCleartextTraffic="false"`), enabled only in `src/debug/AndroidManifest.xml`.

### Release Signing Setup
1. Generate a production upload/release keystore (keep private, never commit `.jks` or `key.properties`):
   ```bash
   cd examora_app/android/app
   keytool -genkey -v -keystore examora-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias examora
   ```
2. Copy `examora_app/android/key.properties.example` to `examora_app/android/key.properties` and fill in your passwords.

### Build Signed APK & Play Store App Bundle (AAB)
```bash
cd examora_app
flutter build apk --release --dart-define=EXAMORA_ENV=prod --dart-define=EXAMORA_API_URL=https://api.yourdomain.edu/api
flutter build appbundle --release --dart-define=EXAMORA_ENV=prod --dart-define=EXAMORA_API_URL=https://api.yourdomain.edu/api
```
Expected outputs:
- APK: `build/app/outputs/flutter-apk/app-release.apk`
- AAB: `build/app/outputs/bundle/release/app-release.aab`

---

## 6. Windows Build Guide (`examora.exe`)

### Configured Settings
- **Executable & Binary Name:** `examora.exe` (`windows/CMakeLists.txt`, `windows/runner/Runner.rc`)
- **Window Title & Icon:** `Examora` (`windows/runner/main.cpp`, multi-resolution `windows/runner/resources/app_icon.ico`)

### Build Steps
1. Enable **Windows Developer Mode** (`start ms-settings:developers`) so Flutter plugins (`flutter_secure_storage_windows`, `file_picker`, `flutter_tts`) can create build symlinks.
2. Build release bundle:
   ```powershell
   cd examora_app
   flutter build windows --release --dart-define=EXAMORA_ENV=prod --dart-define=EXAMORA_API_URL=https://api.yourdomain.edu/api
   ```
3. Distribute the **entire folder** `build\windows\x64\runner\Release\` containing:
   - `examora.exe`
   - `flutter_windows.dll`
   - Plugin DLLs (`flutter_secure_storage_windows_plugin.dll`, `flutter_tts_plugin.dll`, etc.)
   - `data\` asset bundle directory.
   - Ensure end users have Microsoft Visual C++ Redistributable (`vc_redist.x64.exe`).

---

## 7. iOS Build Guide (`com.examora.app`) — Requires macOS + Xcode

### Configured Settings
- **Bundle Identifier:** `com.examora.app` (`ios/Runner.xcodeproj/project.pbxproj`)
- **Display Name:** `Examora` (`CFBundleDisplayName` and `CFBundleName` in `ios/Runner/Info.plist`)
- **Compliance Key:** `ITSAppUsesNonExemptEncryption = false`
- **Icons & Splash:** Complete opaque PNG icon set (`ios/Runner/Assets.xcassets/AppIcon.appiconset`) + branded `#0F172A` `LaunchScreen.storyboard` + `LaunchImage`.

### Build & App Store Distribution (on macOS)
1. Open `examora_app/ios/Runner.xcworkspace` in Xcode:
   - Select **Runner** target -> **Signing & Capabilities** -> select your **Apple Developer Team** and **Automatically manage signing** (or import your App Store Distribution provisioning profile).
2. Build IPA archive:
   ```bash
   cd examora_app
   flutter pub get
   cd ios && pod install && cd ..
   flutter build ipa --release --dart-define=EXAMORA_ENV=prod --dart-define=EXAMORA_API_URL=https://api.yourdomain.edu/api
   ```
3. Upload `build/ios/ipa/examora_app.ipa` via **Transporter** or `xcrun altool` / Xcode Organizer to **App Store Connect**, complete Accessibility/Privacy questionnaires (Microphone/Speech descriptions already configured in `Info.plist`).

---

## 8. macOS Build Guide (`com.examora.app`) — Requires macOS + Xcode

### Configured Settings
- **App Name & Bundle ID:** `PRODUCT_NAME = Examora`, `PRODUCT_BUNDLE_IDENTIFIER = com.examora.app` (`macos/Runner/Configs/AppInfo.xcconfig`)
- **Sandbox & Entitlements:** `macos/Runner/Release.entitlements` enables `app-sandbox`, `network.client`, and `files.user-selected.read-write`.
- **Icons:** Complete `macos/Runner/Assets.xcassets/AppIcon.appiconset` (`16px`–`1024px`).

### Build, Code Signing & Notarization (on macOS)
1. In `macos/Runner.xcworkspace`, configure **Developer ID Application** (direct distribution) or **Mac App Distribution** (Mac App Store) signing certificate.
2. Build release `.app`:
   ```bash
   cd examora_app
   flutter build macos --release --dart-define=EXAMORA_ENV=prod --dart-define=EXAMORA_API_URL=https://api.yourdomain.edu/api
   ```
3. For distribution outside the Mac App Store, enable **Hardened Runtime** in Xcode and notarize the `.dmg`/`.zip` using `xcrun notarytool submit` and `xcrun stapler staple`.

---

## 9. Linux Build Guide (`com.examora.app`) — Requires Linux Host

### Configured Settings
- **Binary Name & App ID:** `examora` / `com.examora.app` (`linux/CMakeLists.txt`)
- **GTK Window Title:** `Examora` (`linux/runner/my_application.cc`)

### Build & Runtime Dependencies (on Linux)
1. Install build & GTK/Secret runtime libraries:
   ```bash
   sudo apt-get update && sudo apt-get install -y \
     clang cmake ninja-build pkg-config libgtk-3-dev liblzma-dev \
     libsecret-1-0 libsecret-1-dev libjsoncpp25 libjsoncpp-dev gnome-keyring
   ```
   > **Note:** `flutter_secure_storage` on Linux uses `libsecret` (`gnome-keyring` / KWallet Secret Service daemon) at runtime.
2. Build release bundle:
   ```bash
   cd examora_app
   flutter build linux --release --dart-define=EXAMORA_ENV=prod --dart-define=EXAMORA_API_URL=https://api.yourdomain.edu/api
   ```
3. Distribute the full bundle folder `build/linux/x64/release/bundle/` (binary `examora`, `lib/`, `data/`).

---

## 10. Production Deployment Guide (Backend + HTTPS + Database + Monitoring)

### 1. Environment Variables
Copy `backend/.env.example` to `backend/.env` (or inject via environment/secret manager). Key safeguards enforced automatically by `Settings.validate_production_security()` when `ENVIRONMENT=production`:
- `SECRET_KEY` **must** be set to a unique random secret `>= 32` characters (`openssl rand -hex 32`); startup aborts if the dev key is detected.
- `BACKEND_CORS_ORIGINS` **must not** contain `*`; provide explicit HTTPS origins (`https://examora.edu,https://portal.examora.edu`).
- `ENABLE_OPENAPI_DOCS` defaults to `false` in production.

### 2. Production Database (PostgreSQL)
`backend/app/database/session.py` configures SQLAlchemy pooling (`DB_POOL_SIZE`, `DB_MAX_OVERFLOW`, `pool_recycle=1800`, `pool_pre_ping=True`) automatically whenever `DATABASE_URL` starts with `postgresql://`:
```env
DATABASE_URL=postgresql+psycopg2://examora_user:STRONG_PASS@db.internal:5432/examora_prod
```

### 3. Persistent File Storage
Mount durable storage for `UPLOAD_DIR` (e.g., `/var/lib/examora/uploads`) and ensure read/write permissions for the app service user so uploaded PDFs/DOCX papers, page previews, and extracted question diagrams persist across container/service restarts.

### 4. HTTPS & Reverse Proxy (Nginx + Gunicorn/Uvicorn Workers)
Run FastAPI behind TLS-terminating Nginx or Caddy:
```bash
gunicorn backend.app.main:app \
  --workers 4 \
  --worker-class uvicorn.workers.UvicornWorker \
  --bind 127.0.0.1:8000 \
  --forwarded-allow-ips='127.0.0.1'
```
Example Nginx TLS server block:
```nginx
server {
    listen 443 ssl http2;
    server_name api.examora.edu;
    client_max_body_size 25M;

    ssl_certificate     /etc/letsencrypt/live/api.examora.edu/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.examora.edu/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

### 5. Logging & Error Monitoring
- **Structured Logging:** Configured in `backend/app/main.py` (`LOG_LEVEL`, rotating file log via `LOG_FILE`, request method/path/status/latency logging, and global exception handler that logs tracebacks while returning clean `500` JSON in production).
- **Security Headers:** Middleware emits `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Strict-Transport-Security` in production.
- **Health Probe:** `GET /api/health` checks live database connectivity (`SELECT 1`) and returns HTTP `200` (`status: healthy` / `degraded`).
- **Sentry Monitoring:** Set `SENTRY_DSN` and install `sentry-sdk[fastapi]` to capture backend errors & traces automatically.
