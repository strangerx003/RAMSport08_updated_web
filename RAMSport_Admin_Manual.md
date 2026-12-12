# RAMSport Administrator Manual

This guide explains how the RAMSport administrator or organisation head configures Google sign-in, approves users, manages access, handles operational mail routing, and uses the Tracker. User-facing instructions are in `RAMSport_User_Manual.md`.

## Tracker and monitoring

Administrators can open `/tracker` or select **Tracker** in the administrator navigation. It shows application uptime, storage status, user activity totals, login/logout events, file saves and file operations, plus best-effort device and IP information from login requests.

The tracker is an operational audit view, not a keystroke monitor. Precise time spent actively editing a file is not inferred from request logs; it requires a future browser heartbeat with appropriate user notice and retention controls.

For deeper operational metrics, the recommended optional stack is **Uptime Kuma + GlitchTip + Prometheus + Grafana**. Uptime Kuma watches availability, GlitchTip collects application errors, and Prometheus/Grafana provide historical dashboards for latency, error rates, resource usage, database health, and service trends. Run these tools on a separate monitoring host or VPS.

## 1. How RAMSport access works

RAMSport uses Google OAuth for sign-in and Google Drive for user-owned project storage.

- A Google account alone does not grant access.
- The administrator must approve the user’s exact Google email address first.
- Users sign in with Google and grant RAMSport permission to create and use a private `RAMSport` folder in their own Google Drive.
- Each user’s files are associated with that user’s RAMSport account.
- Google OAuth tokens are stored server-side and encrypted when cloud storage is configured.

## 2. Administrator deployment checklist

Configure these values as server-side environment variables in the deployment platform. Never use `NEXT_PUBLIC_` for secrets.

Required for Google sign-in and Drive storage:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `RAMSPORT_TOKEN_ENCRYPTION_KEY`
- PostgreSQL connection settings used by the deployment

The Google client secret must never be committed to Git, placed in frontend code, or shared with users.

## 3. Configure Google OAuth

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Select the RAMSport project.
3. Open **APIs & Services → Credentials**.
4. Open the RAMSport OAuth web client.
5. Under **Authorized redirect URIs**, add the exact callback URL for every environment.

Production example:

```text
https://ramsport08.vercel.app/api/auth/google/callback
```

Local development example:

```text
http://localhost:3000/api/auth/google/callback
```

When the application moves to a new domain, add the new domain’s callback URL before testing it:

```text
https://NEW-DOMAIN.example/api/auth/google/callback
```

The URL must match exactly, including protocol, hostname, path, and trailing slash behavior. RAMSport uses `/api/auth/google/callback`; `/api/auth/callback/google` is not a valid RAMSport route.

## 4. Add or approve a user

1. Sign in to RAMSport using the administrator account.
2. Open the **Admin** area.
3. Find **Subscribers** or **Approved subscribers**.
4. Enter the user’s exact Google email address.
5. Save or approve the entry.
6. If available, send the invitation email from the administrator page.

For organisation-wide access, approve an organisation domain where supported. Do not approve a broad domain unless the organisation intends to allow every account in that domain.

## 5. User sign-in process

1. Open the RAMSport application URL.
2. Select **Continue with Google**.
3. Choose the Google account whose email was approved.
4. Review and accept the requested Google Drive permissions.
5. Return to RAMSport.
6. RAMSport creates or opens the user’s private `RAMSport` folder in Google Drive.

The Google email used at sign-in must match the email approved by the administrator. A different Google account will be rejected.

## 6. Working with project files

- Create or open projects from the RAMSport workspace.
- Save documents through the normal RAMSport save controls.
- RAMSport stores cloud-backed documents inside the user’s `RAMSport` Drive folder.
- Users should not rename or delete the `RAMSport` folder while projects are active.
- If a folder is deleted or access is revoked, reconnect Google Drive from RAMSport and allow the folder to be recreated if prompted.

## 7. Administrator user management

Administrators can:

- approve subscriber email addresses;
- approve organisation domains where appropriate;
- send or resend invitations;
- revoke subscriber access;
- review users and enquiry requests;
- create password-based user accounts when that feature is enabled.

Remove access from RAMSport and revoke the application from the user’s Google account when an employee leaves the organisation.

## 8. Troubleshooting

### `redirect_uri_mismatch`

The callback URL is missing or does not exactly match Google Cloud configuration. Add the correct URL under **Authorized redirect URIs**.

### Google sign-in is unavailable

Check that `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, PostgreSQL, and `RAMSPORT_TOKEN_ENCRYPTION_KEY` are configured in the server environment. Restart or redeploy after changing environment variables.

### User is redirected to an unauthorized page

The Google account is not approved, or the user selected a different Google account. Approve the exact email address and retry.

### Drive permission or folder error

The user may have denied access, deleted the RAMSport folder, or revoked Google permissions. Reconnect Google Drive and approve the requested permissions again.

### Local testing does not work

Use the local callback URL in Google Cloud and run RAMSport at `http://localhost:3000`. Do not use the production callback URL for a local server.

## 9. Security rules for administrators

- Never share or commit OAuth client secrets.
- Store secrets only in Vercel/server environment variables or a managed secret store.
- Rotate a client secret immediately if it is pasted into chat, email, source code, or a public document.
- Keep the Google OAuth application in the correct publishing/testing state.
- Approve only known users or trusted organisation domains.
- Use HTTPS in production.
- Keep PostgreSQL and token-encryption credentials server-only.
- Do not place Google credentials in browser JavaScript or `NEXT_PUBLIC_*` variables.

## 10. Moving RAMSport to a new domain

1. Deploy RAMSport to the new domain.
2. Add `https://NEW-DOMAIN/api/auth/google/callback` to Google Cloud **Authorized redirect URIs**.
3. Set the production public-host configuration to the new domain if used by the deployment.
4. Confirm the Google environment variables are present in the new deployment.
5. Test with an approved Google account.
6. Keep the old callback URL only while the old deployment remains in use.

