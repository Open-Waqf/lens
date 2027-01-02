# Sahifah Lens (العدسة)

> Scan a paper, read its text, keep it on your phone, share it. Nothing is uploaded.

<div align="center">
<a href="https://lens.open-waqf.org">
<img src="public/icons/icon-512.png" alt="Sahifah Lens Logo" width="100" height="100" style="border-radius: 20px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
</a>
</div>

Sahifah Lens is a document scanner for Android and the web. It scans paper with the phone's
scanner, reads the text on the device (OCR), keeps the pages in the app's private storage,
and shares them as a PDF or as images. No account, no ads, no cloud. It is built on the
principle of **Amanah** (trust): your documents never leave your hands. Read the
[privacy policy](PRIVACY_POLICY.md).

**Get it:** [Google Play](https://play.google.com/store/apps/details?id=org.openwaqf.lens) or the
[website](https://lens.open-waqf.org). The website shows a Google Play link in the empty
library and in Settings, except on an iPhone or iPad; the Android app does not show it.

---

## What it does

* **Scan.** "+" opens Google's document scanner (ML Kit, part of Google Play services). Lens
  keeps the pages as the scanner made them and offers one button: Share as PDF. Without Google
  Play services, "+" opens the phone's camera app. In a browser, Lens has its own camera view.
* **Import photos**, from the phone or shared from another app. The editor finds the page edges;
  you can move the corners, rotate, and choose Original, Clean or Black & white. PDF files
  cannot be imported.
* **Read.** Text recognition (OCR) in English and Arabic, on the device. Search looks inside the
  pages, and a new document is named after its first words.
* **Share** as PDF, as a smaller PDF, or as images.
* **Keep.** Folders, delete with Undo, and an encrypted backup file (`.slbk`) that restores into
  the library or replaces it. Restore only reads `.slbk` files made by Lens.
* **App Lock (Android).** Fingerprint, face or the phone's PIN. The app is hidden in Recents and
  screenshots are blocked while it is on.
* **Private.** Nothing is uploaded: no analytics, no crash reports, no account. Every browser
  test and every phone test fails if the app reaches the network, and the Android app does not
  have the INTERNET permission.

Good to know:

* **There is no "forgot password".** If you lose a backup's password, nobody can open it.
* **App Lock is a gate, not encryption.** Pages are stored unencrypted in the app's private
  storage, which other apps cannot read. The backup file is the encrypted form.
* **On the web, the browser owns the storage** and can clear it when space is low. Export a backup.

**Platforms:** Android 11 (API 30) or newer; current Chrome, Firefox and Safari. iOS is not built.

---

## How it is built

* **App:** TypeScript, Lit (Web Components), Tailwind CSS, Capacitor 8 for Android.
* **Storage:** the list of documents in IndexedDB (Dexie). Page images in the app's private files
  on Android, in OPFS on the web. Files that no document points to are cleaned up at start, but
  never when the list itself is missing: then Settings offers to recover the pages.
* **OCR:** tesseract.js in a worker, language packs in `public/tesseract/`.
* **PDF:** pdf-lib with an invisible text layer. A bundled Arabic font makes Arabic searchable.
* **Backup:** Web Crypto (PBKDF2-SHA-256, 600,000 rounds, then AES-256-GCM), written and read as a
  stream. Format: [VAULT_SPEC.md](VAULT_SPEC.md).
* **Languages:** English and Arabic (right to left), in `src/lib/i18n.ts`. See
  [docs/TRANSLATIONS.md](docs/TRANSLATIONS.md).
* **Search engines:** `public/sitemap.xml` has one page per language; `updateSeoMeta` in
  `src/app/app-root.ts` sets each one's title and address.

---

## Developer setup

Node 22 or newer (`.nvmrc`), JDK 21 and the Android SDK for the phone build.

```bash
npm ci
npm run dev            # http://localhost:5173
npm run check          # before every commit: typecheck, translations, unit and browser tests
```

| Command | What it does |
|---|---|
| `npm run check -- --desktop --build` | the full check GitHub runs: all screens, against the production build |
| `npm run android:run` | build and install the **Lens Dev** test app on your USB phone (own id, next to the Play Store app) |
| `npm run android:live` | Lens Dev loads from this computer and reloads on every save |
| `npm run test:android` | phone tests on the USB phone |
| `npm run vault:verify <file.slbk>` | a backup's plain header, without the password |
| `npm run release -- --dry-run` | what a release would do; without `--dry-run` it releases (website + Android bundle) |
| `npm run android:release` | only the signed Android bundle for Play Console |
| `npm run play:screenshots` | the Play Store pictures from the real app, English and Arabic |

More: [tests](docs/TESTING.md), [upgrading packages](docs/DEPENDENCIES.md), [timing gates](docs/perf.md),
[contributing](CONTRIBUTING.md), [security](SECURITY.md).

GitHub runs the checks on every push and pull request into `develop`, and deploys
lens.open-waqf.org only from a version tag (made by `npm run release`).

---

## Licence

[PolyForm Perimeter 1.0.1](LICENSE). Free to use, also at work. You may not offer a competing app made from this code,
even a free one, without our written permission.

**Why this licence?** This app is a gift: free, with no ads. We do not want someone to copy it, add ads or trackers, and
sell it to the people it was made for. We chose PolyForm Perimeter because it still lets everyone use the app at work.
It also blocks free copies, so if you want to publish one for a good purpose, write to us: contact@open-waqf.org

<div align="center">
<p><em>Built with ❤️ for the Ummah and Humanity.</em></p>
</div>
