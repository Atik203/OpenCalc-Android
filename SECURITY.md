# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.1.x | ✅ current release |
| < 1.1.0 | ❌ please update |

## Reporting a vulnerability

Please **do not** open a public issue for security problems.

- Use GitHub's private vulnerability reporting:
  <https://github.com/Atik203/OpenCalc-Android/security/advisories/new>
- Include the affected version (Settings → Updates shows the installed version), steps to reproduce,
  impact, and any proof-of-concept you can share.

You can expect an acknowledgement within a few days. This is a personal, non-commercial project
maintained in spare time, so fixes are best-effort.

## Scope & security model

What is relevant to this app:

- **Offline by design** — the calculator, fonts and math engine are bundled locally. There is no
  account system, analytics, ads or telemetry.
- **Network access** is used only when you explicitly open **Settings → Updates** (or launch the app
  with an update check pending) to read the public GitHub Releases API and — only when you tap
  *Install update* — download the release APK over HTTPS.
- **Updater hardening** — the downloader only accepts URLs starting with
  `https://github.com/Atik203/OpenCalc-Android/releases/download/`, follows redirects only to
  `*.github.com` / `*.githubusercontent.com` over HTTPS, stores the APK in the app's private cache
  and hands it to Android's package installer through the app's own `FileProvider`.
- **Signed updates** — Android only installs the downloaded APK if it is signed with the same release
  key as the installed app. The release keystore and its passwords are **not** committed to this
  repository; anyone can build their own APK with their own key.
- **Permissions** — `INTERNET` (GitHub API + update download only), `VIBRATE` (haptics) and
  `REQUEST_INSTALL_PACKAGES` (in-app update installation, user-confirmed in the system dialog).
- **No system keyboard** — the WebView never shows the IME; no external input is accepted beyond
  normal hardware keyboard events.

## Verifying a release APK

Release APKs are published on the
[GitHub Releases page](https://github.com/Atik203/OpenCalc-Android/releases). You can verify the
signer before installing:

```bash
apksigner verify --print-certs OpenCalc-<version>-release.apk
```

Release signing certificate (SHA-256):

```
3076a4b7470c7ac0c9da2b21755b9b3baa6875b9d5f03cc031973d2905694e8a
```

Expected SHA-256 hashes of each APK are listed in its release notes.
