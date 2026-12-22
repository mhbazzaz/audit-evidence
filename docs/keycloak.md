# Keycloak

Keycloak is the identity provider. It stores usernames and passwords, issues tokens, and can later federate LDAP or Active Directory. The API does not store passwords. It stores a local user profile keyed by the Keycloak subject and uses that profile for roles and permissions.

## Local realm

Compose starts Keycloak 25.0.6 in development mode and imports the [demo realm](../infra/keycloak/realm-aem.json). The container mounts the import file only. The extra PostgreSQL database named `keycloak` is unused by this Compose service. Use `docker compose stop` if you need to keep the current container. Preserve changes before removing it.

| Setting | Local value |
|---|---|
| URL | http://localhost:8080 |
| Admin console user | `admin` |
| Admin console password | `KEYCLOAK_ADMIN_PASSWORD`, default `change-me-keycloak` |
| Realm | `aem` |
| Client | `aem-web` (public) |
| Audience mapper | `aem-api` |
| Access token lifetime | 900 seconds |
| SSO idle timeout | 1800 seconds |
| Direct access grants | enabled, used by the desk login form |
| Standard flow | enabled |
| Redirect URIs | `http://localhost:5173/*`, `http://localhost:4173/*` |

Open the admin console at http://localhost:8080 and sign in with the Keycloak admin account, not with the Demo Bank `admin` user.

## How sign-in works

1. The login page posts username and password to
   `POST /realms/aem/protocol/openid-connect/token`
   with `grant_type=password` and `client_id=aem-web`.
2. Keycloak returns an access token and a refresh token.
3. The web app stores both in `sessionStorage`.
4. API calls send `Authorization: Bearer <access token>`.
5. The API loads Keycloak JWKS from
   `http://localhost:8080/realms/aem/protocol/openid-connect/certs`
   and verifies the issuer and the configured audience. The demo audience is `aem-api`.
6. The API looks up `User.keycloakSub = token.sub`. If that local user is missing or not `ACTIVE`, the API returns 401 `User is not provisioned`.
7. When the access token expires, the web app posts the refresh token to the same token endpoint and retries the API call once.

The imported demo subjects are fixed so they match the seed:

| Username | Keycloak subject |
|---|---|
| admin | `11111111-1111-1111-1111-111111111111` |
| auditor | `22222222-2222-2222-2222-222222222222` |
| reviewer | `33333333-3333-3333-3333-333333333333` |
| owner | `44444444-4444-4444-4444-444444444444` |

## Local authorization

After authentication the API reads permissions from PostgreSQL. [Default grants](../apps/api/src/domain/permissions.ts) apply to newly seeded roles. The seed preserves later changes. Unit membership, delegation, classification and record ownership can limit access even when a page is visible.

| Role | What the desk allows |
|---|---|
| Administrator | Every permission, including Administration and Reports |
| Audit Manager | Read evidence and documents, approve or reject evidence, run audits, generate reports and inspect Operations |
| Reviewer | Read evidence and documents, approve or reject evidence, use search and the assistant |
| Evidence Owner | Create and submit evidence, manage documents, read audits and controls |
| Viewer | Read evidence, audits, controls, documents, and search |

`GET /api/v1/auth/me` returns the local user and the permission list. The web app uses that list to hide pages and actions.

An administrator can change a user's application roles on the Administration page. That change does not create or delete the Keycloak account.

## Add a user

A usable account needs both sides.

1. In Keycloak, open realm `aem` and create the user. Set a password. Copy the user id.
2. In PostgreSQL, insert a `User` row for Demo Bank with that id as `keycloakSub`, plus email and display name.
3. Assign an application role in Administration, or insert the `UserRole` row.
4. Ask the user to sign in on the desk.

If you create the Keycloak user and skip the local row, login succeeds at Keycloak and the API returns `User is not provisioned`.

If you recreate the realm and Keycloak assigns new user ids, update `keycloakSub` in PostgreSQL or restore the imported ids.

## Environment

```sh
AUTH_MODE=keycloak
KEYCLOAK_URL=http://localhost:8080
KEYCLOAK_REALM=aem
KEYCLOAK_CLIENT_ID=aem-web
KEYCLOAK_AUDIENCE=aem-api
```

`AUTH_MODE=test` is only for automated tests. It verifies HS256 tokens signed with `JWT_TEST_SECRET`. Do not use test mode in a shared environment.

## Production notes

- Run Keycloak behind TLS. The local Compose file uses `start-dev` and `sslRequired: none`.
- Turn off direct access grants if you move the desk to the standard authorization-code flow with PKCE. The current login form uses the password grant.
- Keep the realm client redirect URIs and web origins aligned with the real web host.
- Store the Keycloak admin password and any LDAP bind secret outside the image.
- Export the realm after you add users or identity providers. See [backup-restore.md](backup-restore.md).
- LDAP or Active Directory federation belongs in Keycloak. After federation, still provision the local `User` row and application role.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Discovery fails | Run `curl -fsS http://localhost:8080/realms/aem/.well-known/openid-configuration` and inspect `docker compose logs --tail=80 keycloak`. |
| Browser cannot reach the token endpoint | Check the browser-visible `VITE_KEYCLOAK_TOKEN_URL`, `VITE_KEYCLOAK_CLIENT_ID` and web origins. Both localhost ports 5173 and 4173 are allowed in the demo. |
| Token is rejected | Compare issuer, realm, audience and subject with the API settings. A custom hostname can change the issuer. |
| User is not provisioned | Check the local active profile and exact subject. For a demo database missing demo profiles, run `npm start -- --db-only --seed`. This cannot create Keycloak accounts or transfer a subject from another organization. |
| User is signed in but a page is hidden | Check `GET /api/v1/auth/me` and the assigned roles. Sign in again after changing access. |

Avoid including raw access tokens, refresh tokens or passwords in diagnostic output.
