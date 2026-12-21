# AstroSaathi — Separate Admin Web Panel

This folder is completely **separate from the Flutter mobile app**. Nothing here is bundled into the Android/iOS APK/AAB — normal users never see any admin UI.

## What it shows
- KPI cards: **Total Registered Users**, **Google Sign-Ups**, **Mobile Number Logins**, **Email Logins**, **Active Today**, and **Saved Birth Profiles**.
- Searchable, filterable user table (`name`, `phoneNumber`, `email`, `authProvider`, `profilesCount`, `createdAt`, `lastLoginAt`).
- One-click **Export Users CSV** (authenticated request, formula-injection-safe).

## Security
- Every backend endpoint (`/admin/stats`, `/admin/users`, `/admin/export-csv`, `/admin/dashboard`) requires:
  1. A valid Firebase ID token (`AuthGuard`).
  2. Membership in `ADMIN_EMAILS` or `ADMIN_UIDS` in `api/.env` (`AdminGuard`).
- Tokens are stored only in `sessionStorage` (cleared automatically when the tab closes or on Sign Out).
- All rendered values are HTML-escaped to prevent XSS.

## How to run / host
1. Set your admin account in `api/.env` (never commit):
   ```env
   ADMIN_EMAILS=your-admin-email@gmail.com
   ADMIN_UIDS=your_firebase_uid
   ```
2. Start the NestJS API:
   ```powershell
   cd api
   npm run start:dev
   ```
3. Open `admin-web/index.html` in a browser (the default API Base URL is already `http://localhost:3000/api/v1` matching `app.setGlobalPrefix('api/v1')` in `api/src/main.ts`). Or deploy `admin-web/` separately on Vercel / Netlify / Cloudflare Pages / Firebase Hosting under a private URL like `admin.yourdomain.com`.
4. Make sure CORS in `api/src/main.ts` allows your admin web origin when hosted remotely.
