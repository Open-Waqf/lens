# Security

## Report a problem

Do not open a public GitHub issue. Write to **security@open-waqf.org** with:

- the steps to reproduce it,
- what it allows (for example "the app lock can be passed on Android"),
- the device, the Android or browser version, and the Lens version.

We acknowledge reports within **48 hours** and follow a **90-day disclosure policy**.

Lens has no server, no account, no analytics and no crash reports. Nobody sees a fault
unless someone reports it.

## What Lens protects

- **Nothing is uploaded.** The Android app has no INTERNET permission, and every test fails
  if the app reaches the network.
- **Backup files** (`.slbk`) are encrypted with the password you choose: PBKDF2-SHA-256
  (600,000 rounds), then AES-256-GCM. Format: [VAULT_SPEC.md](VAULT_SPEC.md). There is no
  "forgot password".
- **App Lock (Android)** asks for a fingerprint, a face or the phone's PIN, hides the app in
  Recents and blocks screenshots. It is a gate, not encryption: pages are stored unencrypted
  in the app's private storage, which other apps cannot read.

## In scope

- A weakness in the `.slbk` format or in the way it is written and read.
- A way around the app lock.
- Pages, text or thumbnails that end up where another app can read them.
- Any request the app sends to the network.

## Out of scope

- A rooted or otherwise compromised device.
- A weak backup password.
- Faults in the browser's own storage (OPFS, IndexedDB) or in Android itself.
