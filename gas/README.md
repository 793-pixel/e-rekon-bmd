# Apps Script backend

This directory contains the initial server-side foundation for E-REKON BMD.

- `Code.gs`: authentication, account administration, single-session enforcement, 30-minute inactivity expiry, Drive-backed JSON storage, server-side module write restrictions, and audit events.
- `appsscript.json`: V8 runtime and Asia/Jakarta timezone.

Read [the setup guide](../docs/AUTH-BACKEND-SETUP.md) before deployment.

**Not production-ready yet:** the existing GitHub Pages frontend still uses browser localStorage and has not been integrated with HtmlService / `google.script.run`. Do not use this backend with real BMD data until integration, deployment configuration, and security tests are complete.


Antarmuka HtmlService: `Index.html`. Lihat `../docs/AUTH-BACKEND-SETUP.md` untuk status integrasi dan batasan sebelum deployment.
