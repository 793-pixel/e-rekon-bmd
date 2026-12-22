# Apps Script backend

This directory contains the Google Apps Script backend and HtmlService application shell for E-REKON BMD.

- `Code.gs`: authentication, account administration, single-session enforcement, 30-minute inactivity expiry, Drive-backed JSON storage, guarded initial migration, server-side module write restrictions, and audit events.
- `Index.html`: HtmlService login shell, authenticated app bootstrap, and browser-to-Drive synchronization bridge.
- `appsscript.json`: V8 runtime and Asia/Jakarta timezone.

Read [the setup guide](../docs/AUTH-BACKEND-SETUP.md) before deployment.

**Not production-ready yet:** core integration is present but has not been tested in a real Apps Script deployment or browser session. Do not use with real BMD data until migration, synchronization, permissions, print audit, and security tests pass.


Antarmuka HtmlService: `Index.html`. Lihat `../docs/AUTH-BACKEND-SETUP.md` untuk status integrasi dan batasan sebelum deployment.
