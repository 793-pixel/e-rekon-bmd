# Frontend Supabase integration

The static GitHub Pages entry point is `index.html`. It preserves the E-REKON BMD interface and loads:

- `supabase-config.js` — public Supabase project URL only.
- `supabase-api.js` — browser adapter mapping UI requests to Edge Function actions.
- `script.js` — application modules, calculations, data entry, and PDF generation.
- `style.css` and `assets/` — interface styling and local image assets.

## Supabase configuration

The public project URL is configured in `supabase-config.js`. Never put the service-role key, database password, or bootstrap secret in this file or anywhere in the GitHub Pages repository.

The Edge Function secret `APP_ORIGIN` must match the exact GitHub Pages origin: `https://793-pixel.github.io`.

## First launch behavior

- The administrator logs in using the account created by the one-time bootstrap process.
- If no application snapshot exists, only the administrator sees the one-time **Siapkan database baru** action.
- This action creates a fresh, empty application snapshot from the application's blank structure. It does not import `e-rekon-bmd-data.json` or any sample data.
- Operators cannot initialize the database and cannot enter until the administrator has prepared it.
- Once initialized, the server snapshot is authoritative. Browser-local legacy data is not automatically substituted.
- Master SKPD and operational data are entered through the application after initialization.
- The opening-balance Excel template includes `PERSEDIAAN`. That column is optional when importing older templates; if absent, the existing opening inventory balance is preserved.
- Normal saves use a server revision number. The Edge Function checks the operator's proposed changes against the current server snapshot, and the database save RPC independently preserves protected master and opening-balance data.
- Operators may work with operational mutation and manager-balance fields; they cannot change Master SKPD, pejabat, opening balances, SIMDA imports, or BAR identity settings.
- Users can change their own password after login; reset passwords issued by the administrator force a password change at next login.
- Full-data backup, restore, and reset controls are administrator-only.

The separate in-app backup/restore feature remains an application backup facility; it is not used to import the old sample file during first launch.

## Integration boundaries

The Supabase frontend does not call `google.script.run`. Login, session, password changes, application load/save, user management, audit listing, and print audit use the Supabase API adapter.

The legacy Apps Script deployment and Google Drive data file remain untouched. The archived source under `gas/` is retained as a reference; it is not the runtime backend for this frontend.

## Current verification status

- Supabase Edge Function is deployed. The latest operator-permission and logout-audit changes exist in the GitHub branch and are not live until the function is redeployed.
- Administrator login and `loadApplicationData` were successfully tested against Supabase.
- The load test returned `data: null` and revision `0`, confirming that no application snapshot had been initialized at that point.
- Frontend JavaScript and inline authentication script pass syntax checks.
- PDF upload/download to the private Storage bucket is not yet implemented.
- Static audit has also corrected the save-queue overwrite race, protected administrator-only backup/restore/reset actions, synchronized manual Master SKPD identity edits with the SIMDA table, preserved manager-balance fallback for identity-only SIMDA rows, and cleaned paired transfers when SKPD are removed.
- Full browser tests on PC and mobile, Excel import tests, CRUD tests, and final PDF layout acceptance remain outstanding.

Do not merge to `main`, activate public hosting, or disable the old Apps Script deployment until the remaining acceptance tests pass and the administrator approves cutover.
