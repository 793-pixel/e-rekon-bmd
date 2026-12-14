# Frontend Supabase integration

The static GitHub Pages entry point is now `index.html`. It preserves the current E-REKON BMD interface and loads:

- `supabase-config.js` — public Supabase project URL only.
- `supabase-api.js` — browser adapter that maps the existing UI calls to the Edge Function actions.
- `script.js` — existing application modules and data calculations.

## Configuration required before the first live test

Edit `supabase-config.js` and set the new project's public URL:

```js
window.EREKON_SUPABASE_CONFIG = Object.freeze({
  url: 'https://YOUR-PROJECT-REF.supabase.co'
});
```

Do not put the service-role key, database password, or bootstrap secret in this file or anywhere in the GitHub Pages repository.

Set the Edge Function secret `APP_ORIGIN` to the exact GitHub Pages origin, normally `https://793-pixel.github.io`. Deploy the function and SQL migration before attempting login.

## First launch behavior

- Admin can log in after the one-time bootstrap action creates the first administrator.
- If the application snapshot does not yet exist, admin receives a protected one-time import panel. The administrator can import the legacy JSON snapshot or explicitly choose to start with new default data. Existing server data cannot be overwritten.
- Operators cannot initialize the database and cannot enter until the administrator has initialized it.
- If the server already has a snapshot, it is loaded as the authoritative state. The browser's old `spn_bmd_v2` local snapshot is not automatically substituted or deleted.
- Normal saves use the server revision and preserve protected master data for operators.

## Integration boundaries

The frontend no longer calls `google.script.run`. The user-management actions, audit listing, and print audit now use the same Supabase API adapter. The legacy Apps Script project and Google Drive JSON file are not modified by these commits.

## Not yet complete

This branch is an integration build, not a production cutover. The URL is still blank until a Supabase project exists. SQL and Edge Function must be deployed, then tested against that project. Data migration from the private Google Drive JSON snapshot, PDF Storage upload/download, real-browser PC/mobile tests, and final GitHub Pages activation remain separate acceptance steps. Do not disable the old Apps Script deployment before these checks pass.
