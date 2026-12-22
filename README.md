# Password reset backend

Express, SQLite (built into Node 22.13+) and bcrypt.

    npm install
    npm test
    npm run seed
    npm start

Request a link (it prints in the server console):

    curl -X POST localhost:3000/auth/forgot-password -H 'content-type: application/json' -d '{"email":"demo@example.com"}'

Set a new password:

    curl -X POST localhost:3000/auth/reset-password -H 'content-type: application/json' -d '{"token":"TOKEN","password":"my-new-password"}'

## Pages
- `/forgot-password` requests a link.
- `/reset-password` is where the emailed link lands.

## Before production
- Plug an email provider into `src/mailer.js`.
- Set `APP_URL` to the HTTPS address where this app is served.
- Make login/session checks compare `token_version`, or delete the user's sessions on reset. This project has no login.
- Store emails trimmed and lowercased at signup.
- Behind a proxy, set Express `trust proxy`. With several instances, use a shared rate-limit store.
- Consider a per-email limit and a "your password was changed" email.

## Deploy on Render
1. Push this folder to a GitHub repository (`render.yaml` at the root).
2. In Render: New > Blueprint, then pick the repository.
3. Set `RESEND_API_KEY`, and set `DEMO_EMAIL` to the email of your Resend account.

The free plan loses the SQLite file on every restart or redeploy. Use Postgres for real users.
With `onboarding@resend.dev`, mail only reaches your own Resend account. Verify a domain and set `MAIL_FROM` to email others.
