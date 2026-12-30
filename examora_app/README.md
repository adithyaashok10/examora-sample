# examora_app — Cross-Platform Flutter Client for Examora

Cross-platform Material 3 Flutter client for **Examora** (**Android, iOS, Windows, macOS, Linux**), preserving the existing React web app (`../frontend/`) and FastAPI + SQLAlchemy backend (`../backend/`).

---

## 1. Architecture Overview

`examora_app` strictly separates presentation, routing, state, and network layers without duplicating Python OCR, document extraction, or WCAG rule-validation logic on the client:

```
lib/
  main.dart                 # ProviderScope entrypoint
  app/                      # Root ExamoraApp, GoRouter routes, Material 3 themes
  core/
    api/                    # DioClient with JWT interceptor & 401 handler
    config/                 # Environment-based API config (dev / staging / prod)
    constants/              # FastAPI endpoints & storage/UI constants
    errors/                 # ApiException typed HTTP/network error translation
    storage/                # FlutterSecureStorage (JWT) & SharedPreferences (URL)
    accessibility/          # Riverpod AccessibilityConfig & adaptive mode presets
    widgets/                # AdaptiveScaffold (NavigationBar / NavigationRail)
  features/
    authentication/         # Auth entry & session module
    student/                # Student dashboard, exams, results module
    faculty/                # Faculty courseware, OCR review & grading module
    administrator/          # Admin KPIs, user/role & audit-log module
    examinations/           # Timed exam delivery & answer sync module
    accessibility/          # Blind / Low-Vision / Color-Blind accommodation UI
    settings/               # Runtime environment switcher & /api/health tester
  shared/
    models/                 # Shared DTOs (e.g., ApiHealthStatus)
    services/               # Shared API services (BackendHealthService)
    widgets/                # Dual-coded WCAG status chips & shared components
```

---

## 2. Environment-Based API Configuration

| Environment (`EXAMORA_ENV`) | Target Platform | Default Base URL |
|---|---|---|
| `dev` (default) | Android Emulator | `http://10.0.2.2:8000/api` |
| `dev` (default) | Windows / macOS / Linux / iOS Simulator | `http://localhost:8000/api` |
| `staging` | All platforms | `https://staging-api.examora.edu/api` |
| `prod` | All platforms | `https://api.examora.edu/api` |

Override at run/build time via `--dart-define`:

```bash
flutter run --dart-define=EXAMORA_ENV=dev --dart-define=EXAMORA_API_URL=http://192.168.1.10:8000/api
```

---

## 3. Prerequisites & Setup

1. **Start FastAPI Backend** (from repository root):
   ```powershell
   .\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
   ```
   *(Bind `--host 0.0.0.0` so Android emulators and physical mobile devices can connect.)*
2. **Windows Desktop Prerequisites:** Enable **Windows Developer Mode** (`start ms-settings:developers`) and install **NuGet CLI** (`winget install Microsoft.NuGet`, required by `flutter_tts`). If you get a stale `cmake_install.cmake` / `C:/Program Files` error after changing settings, delete `build\windows` and rebuild.
3. **Android:** Ensure Android SDK platform licenses are accepted (`flutter doctor --android-licenses`).
4. **iOS / macOS:** Run `pod install` on macOS (`ios/` & `macos/`) with Xcode installed.
5. **Linux:** Install `clang`, `cmake`, `ninja-build`, `pkg-config`, `libgtk-3-dev`, and `libsecret-1-dev` for `flutter_secure_storage_linux`.

---

## 4. Verification & Release Commands

```bash
cd examora_app
flutter pub get
flutter analyze
flutter test
flutter run -d windows   # or -d android / -d ios / -d macos / -d linux

# Production release builds (App ID: com.examora.app)
flutter build apk --release --dart-define=EXAMORA_ENV=prod --dart-define=EXAMORA_API_URL=https://api.examora.edu/api
flutter build appbundle --release --dart-define=EXAMORA_ENV=prod --dart-define=EXAMORA_API_URL=https://api.examora.edu/api
flutter build windows --release --dart-define=EXAMORA_ENV=prod --dart-define=EXAMORA_API_URL=https://api.examora.edu/api
```

For full Android release signing (`android/key.properties.example`), iOS/macOS Xcode signing, Linux dependencies, and FastAPI HTTPS/PostgreSQL/Sentry deployment instructions, see **[../docs/DEPLOYMENT_AND_BUILD_GUIDE.md](../docs/DEPLOYMENT_AND_BUILD_GUIDE.md)**.
