# Examora Cross-Platform Flutter App — Setup & Deployment Guide

The Examora Flutter application (`flutter_app/`) targets **Android, iOS, Windows Desktop, macOS Desktop, and Linux Desktop** from a single modular codebase communicating with the preserved FastAPI backend (`backend/`).

---

## 1. Prerequisites

1. **Flutter SDK (Stable 3.38+ / Dart 3.10+)** installed and on `PATH`.
2. **Backend Running:**
   ```powershell
   # From Examora workspace root
   .\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
   ```
   > **Note `--host 0.0.0.0`:** Required so Android emulators (`10.0.2.2:8000`) and physical mobile devices on your Wi-Fi (`http://<PC_LAN_IP>:8000`) can reach FastAPI cleanly.
3. **Platform Toolchains:**
   - **Windows Desktop:** Visual Studio Desktop C++ workload + **Windows Developer Mode** enabled (`start ms-settings:developers`) so Flutter plugin symlinks generate cleanly.
   - **Android:** Android SDK (`flutter doctor --android-licenses`) + JDK 17+.
   - **iOS / macOS:** macOS host with Xcode & CocoaPods (`pod install`).
   - **Linux:** `clang`, `cmake`, `ninja-build`, `pkg-config`, `libgtk-3-dev`, `libsecret-1-dev` (required by `flutter_secure_storage_linux`).

---

## 2. Network Configuration (Dev & Production)

The Flutter app never hardcodes `localhost` for mobile platforms:

| Target Platform | Default API Base URL | Notes |
|---|---|---|
| Android Emulator | `http://10.0.2.2:8000/api` | Automatically chosen when running on Android |
| Windows / macOS / Linux / iOS Sim | `http://localhost:8000/api` | Connects to backend on same computer |
| Physical Android / iOS Device | `http://<PC_LAN_IP>:8000/api` | Set via in-app **Server URL** dialog or build `--dart-define` |
| Production Deployment | `https://api.examora.edu/api` | Enforces TLS HTTPS; pass via `--dart-define=EXAMORA_API_URL=https://...` |

To override at build time:
```bash
flutter build apk --release --dart-define=EXAMORA_API_URL=https://api.youruniversity.edu/api
```

---

## 3. Running & Building per Platform

```bash
cd flutter_app
flutter pub get
flutter analyze
flutter test
```

- **Windows Desktop:**
  ```bash
  flutter run -d windows
  flutter build windows --release
  ```
- **Android Mobile / Tablet:**
  ```bash
  flutter run -d android
  flutter build apk --release
  ```
- **iOS (on macOS):**
  ```bash
  flutter build ios --release
  ```
- **macOS Desktop (on macOS):**
  ```bash
  flutter build macos --release
  ```
- **Linux Desktop (on Linux):**
  ```bash
  flutter build linux --release
  ```

---

## 4. Platform Accessibility & Technical Notes

- **Blind Mode:** Android TalkBack, iOS VoiceOver, and Windows Narrator/NVDA receive full `Semantics` trees, headings, and announcements via `SemanticsService` + `flutter_tts`.
- **Voice-to-Text (`Alt+V`):** Supported natively on Android, iOS, macOS, and Windows via `speech_to_text`. On Linux hosts lacking native speech recognizer bindings, `VoiceCommandService` catches `MissingPluginException` cleanly and directs the user to keyboard input.
- **TTS on Linux Desktop:** `flutter_tts` may have limited desktop plugin support depending on distro packages; calls are safely guarded so the UI and examination timer never fail.
