# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 2.0.x | ✅ current release |
| < 2.0.0 | ❌ please update |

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
- **Network access** is used to read the public GitHub Releases API for update checks — at most once
  per 24 h automatically when **Check for updates automatically** is enabled (silent on failure) or
  when you tap **Check** — and, only when you tap *Install update*, to download the release APK over
  HTTPS. The calculator itself never makes network calls.
- **Updater hardening** — the downloader only accepts URLs starting with
  `https://github.com/Atik203/OpenCalc-Android/releases/download/`, follows redirects only to
  `*.github.com` / `*.githubusercontent.com` over HTTPS, and requires the GitHub Release asset's
  `digest` (`sha256:…`). `AppUpdaterPlugin` computes SHA-256 while streaming to a temporary file,
  compares it with the expected digest using `MessageDigest.isEqual`, deletes the temporary file and
  any cached APK on mismatch, and only then stores the verified APK in the app's private cache and
  hands it to Android's package installer through the app's own `FileProvider`. Releases without a
  valid digest are blocked with a clear message instead of being installed.
- **Signed updates** — Android only installs the downloaded APK if it is signed with the same release
  key as the installed app. The release keystore and its passwords are **not** committed to this
  repository; anyone can build their own APK with their own key.
- **Signing-mismatch preflight (v2.2.0)** — `AppUpdaterPlugin` reports the installed package's
  `debuggable` flag and signer certificate SHA-256 and, after the SHA-256 download check, compares
  the downloaded APK's signer certificate with the installed app before launching the installer. A
  mismatch resolves `{ ok:false, code:"SIGNATURE_MISMATCH" }` and never starts the installer; the
  verified cached APK can only be copied to Downloads (`saveApkToDownloads`: MediaStore Downloads on
  Android 10+, SAF document picker on Android 8–9) for the guided backup → uninstall → reinstall →
  restore migration. The official release certificate SHA-256 is pinned in
  `mobile/src/lib/signing.ts` (`3076a4b7470c7ac0c9da2b21755b9b3baa6875b9d5f03cc031973d2905694e8a`);
  unknown signer information never blocks the normal flow. Debug builds cannot update in place to
  release builds (Android signature enforcement).
- **Permissions** — `INTERNET` (GitHub API + update download only), `VIBRATE` (haptics) and
  `REQUEST_INSTALL_PACKAGES` (in-app update installation, user-confirmed in the system dialog).
  Backup/restore uses Android's Storage Access Framework document picker and needs no storage
  permission.
- **System keyboard** — the WebView keeps the IME hidden everywhere (launch, tap, resume and focus
  changes, `adjustNothing` so the layout never resizes). The single exception is the dedicated
  History search input: it may raise the system keyboard only while focused and hides it again on
  blur/back/close. Hardware keyboard events remain supported.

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

Expected SHA-256 hashes of each APK are listed in its release notes; GitHub Releases also publishes
an asset `digest` (`sha256:…`) and the in-app updater verifies downloads against it before launching
Android's installer. You can check an APK locally with `sha256sum` / `Get-FileHash -Algorithm SHA256`.
