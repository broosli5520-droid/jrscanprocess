# JR Scan Process — database initialization release

Keep the existing Worker and Pages projects and the existing jr_db database. Do not delete or reset anything. No R2 required.

## Dashboard route (recommended for this existing deployment)
1. Extract this ZIP. Upload files and folders to the existing GitHub root, including scripts, functions, migrations and public. **Do not replace the working wrangler.jsonc** containing your actual database ID. If uploading a fresh configuration, replace its placeholder with the actual ID first.
2. Worker Settings > Builds: build command `npm run build`, deploy command `npm run deploy:ready`, root `/`. This command applies tracked D1 migrations before deploying. The build token needs D1 edit permission as well as Worker deployment permissions. If permission is denied, use the Windows route below. If migrations were applied manually, inspect history before using this command. The reported database was empty except _cf_KV.
3. Deploy the latest commit. Pages settings: `npm run build`, output `dist`, root `/`, branch `main`. Keep Pages Functions enabled. Both projects should use the latest commit.
4. Check https://jrscanprocess.pages.dev/api/public/bootstrap and https://jrscanprocess.pages.dev/api/public/page/home then open the homepage. Verify settings, services and content are returned.

## Windows alternative
Install Node.js LTS, extract ZIP, double-click SETUP-WINDOWS.bat. Authorize Wrangler in the browser, enter the existing jr_db ID if prompted. It installs dependencies, builds, applies migrations and deploys the Worker. Upload source to GitHub to update Pages. Do not run both deployment methods simultaneously.

## Admin
Set a private SETUP_TOKEN secret on the Worker and open https://jrscanprocess.pages.dev/admin to create the owner. Remove the setup token after setup. Set the actual business contact and WhatsApp number. Seed content is demonstration content, not verified business claims. Test order submission, login/logout and edits before customer use.

See DEPLOYMENT.md and TEST_REPORT.md for details. Live deployment and full npm build have not been verified in this environment.
