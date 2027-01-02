# Contributing to Sahifah Lens

Thank you for helping. Read this page first, then [docs/TESTING.md](docs/TESTING.md).

## Rules that do not bend

1. **Nothing leaves the device.** No analytics, no crash reports, no remote fonts or scripts,
   no server call of any kind. Every browser test fails if the app reaches the network, and
   the Android app has no INTERNET permission.
2. **Everything is done on the device:** scanning, text recognition, PDF, backup.
3. **A user's documents are never lost.** Old backups must keep restoring
   (`tests/fixtures/backups/`), a save must survive the app being closed halfway, and a file
   that could not be read is never deleted.

## Code

- **Heavy work runs in a worker:** edge detection (`src/lib/scan/`), image processing
  (`src/lib/image/`) and text recognition (`src/lib/ocr.ts`). The main thread only draws the
  screen. Pass large buffers as transferables, and close every `ImageBitmap` when done.
- **Storage:** the list of documents is in IndexedDB (Dexie). Page images are files: the
  app's private folder on Android, OPFS on the web (`src/services/filestore/`). Never store
  an image in the database. A page's file is written first and its record after; a record is
  changed inside a Dexie transaction.
- **Backup format:** [VAULT_SPEC.md](VAULT_SPEC.md). A change to `src/lib/crypto/pbe.ts` must
  keep every older `.slbk` readable. Only the browser's own `crypto.subtle` is used, no
  crypto library. After a change, run
  `npm run test:unit -- tests/unit/crypto.test.ts tests/unit/restore-error.test.ts`, export a
  backup, and read its header with `npm run vault:verify <file.slbk>`.
- **Every fix comes with a test** that fails on the code before the fix.

## Texts and languages

- No text is written in a screen's code. Every text is a key in `src/lib/i18n.ts` (English
  and Arabic), shown with `t(...)`.
- `npm run check-i18n` fails if a language misses a text, if a text is unused, or if a
  translation uses a placeholder the English text does not have.
  `scripts/i18n-known-gaps.json` lists accepted gaps. It is empty: keep it that way.
- Plurals: Arabic needs different words for one and for several, so a count gets two texts
  (`…_one`, `…_other`) and the code picks one. Never glue an English "s" onto a text.
- Arabic words: المسح الضوئي is always "scan" and محو is always "erase". Never مسح alone for
  erasing: it reads as scanning.
- Dates follow the app's language (`toLocaleDateString(i18n.getLocale())`), not the phone's.

## Before a pull request

1. Branch from `develop` (`feat/...` or `fix/...`).
2. Run `npm run check`. GitHub runs the same checks on all screens, against the production
   build, on every pull request into `develop`.
3. A change to sharing, files, the scanner or the app lock is also checked on a real phone
   with `npm run test:android`.
4. Read [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md) before upgrading a package.
5. In the pull request, say why the change is needed.
