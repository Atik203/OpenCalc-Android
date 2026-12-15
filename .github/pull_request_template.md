## Summary

<!-- What does this PR change and why? Link related issues: Fixes #123 -->

## Area

- [ ] Native Android code (`android/.../app/opencalc/calculator/`)
- [ ] Native overlay (`mobile/native.css`, `mobile/native.js`)
- [ ] Build scripts / assets / workflow
- [ ] Website (`site/`)
- [ ] Docs (README, CHANGELOG, NOTICE, …)

## Tested on

- Device / emulator & Android version:
- App version / build:
- Calculator models & editions checked (if UI changed — ideally all 11):
  - [ ] fx-991EX Black / Blue / Pink
  - [ ] fx-991CW Black / Pink
  - [ ] fx-991ES PLUS Black / Blue / Pink / Classic
  - [ ] fx-100MS Black / Classic

## Checklist

- [ ] `OpenCalc 991-EX.html` is untouched (overrides live in `mobile/`)
- [ ] Sizes use container-query units (`cqw`), no fixed `px` for calculator elements
- [ ] No keystore, passwords, `local.properties`, `www/`, `dist/` or `node_modules/` committed
- [ ] `CHANGELOG.md` updated under `Unreleased` for user-facing changes
- [ ] Settings sheet opens/closes (gear + back), haptics fire on keys, updater reports correctly
- [ ] No text-on-text or text-on-key collisions at 360×800, 320×568, 844×390, 768×1024
- [ ] Screenshots / recording attached for UI changes

## Screenshots

<!-- Before / after images if the UI changed -->
