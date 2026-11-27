# Ubuntu Aid Mobile (Flutter)

Cross-platform Flutter/Dart source for Android and iOS, styled with the Premium Emerald palette. This app consumes the shared FastAPI `/api/v1` API; it is not an offline aid service. Flutter/Dart were not installed in the scaffold environment, so analysis, tests, native builds and store release are not claimed. Android/iOS runner directories must be generated with Flutter.

## Configure and run

From `mobile/` using a Flutter SDK:

```sh
flutter create --platforms=android,ios .
flutter pub get
flutter analyze
flutter test
flutter run --dart-define=API_BASE_URL=https://your-api-host.example/api/v1
```

The default is `http://localhost:8000/api/v1`. Android emulators typically reach a host service at `http://10.0.2.2:8000/api/v1`; physical devices need a reachable HTTPS API. Do not pass credentials or private API keys through `--dart-define`. Access and rotating refresh tokens are stored with `flutter_secure_storage` (Keychain on iOS and encrypted Android storage). Refresh token rotation is handled by the client.

## API contract used by this client

- `GET /categories`, `GET /requests` (public approved-only discovery).
- `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, and `GET /auth/me`. Registration supports applicants/helpers only; admin accounts are provisioned out of band. Passwords require at least 12 characters.
- `GET /requests/mine`, `POST /requests` with `category_id`, `title`, `description`, `amount_kes`, and optional broad `broad_region`.
- `GET /saved-requests`, `POST /saved-requests/{request_id}`, `DELETE /saved-requests/{request_id}` for helpers.
- `POST /contact-requests`, `GET /contact-requests/mine`, `POST /contact-requests/{id}/consent`, and consent-gated `GET/POST /contact-requests/{id}/messages`.
- `GET /admin/requests` and `POST /requests/{id}/moderate?decision=approved|rejected` for admins. Approval fails closed until applicant verification is marked `verified`; this repository has no verification upload/review workflow.
- `GET /donations/mine` is read-only. `POST /donations` deliberately does not initiate Daraja or accept a payment.

Authenticated calls use `Authorization: Bearer <access token>`. Server-side authorization remains mandatory. The client never exposes private contact or identity fields publicly. Contact interest does not send a message or contact values; applicants must approve a channel before private messaging is permitted. Email/WhatsApp delivery, push, identity document uploads, verified email and payments are not configured.

## Operational limits

The API uses SQLite by default for local development and can use PostgreSQL via `DATABASE_URL`; no production database or hosting service is configured. The web/browser and mobile apps must be pointed at the exact versioned API URL, with its CORS origins configured for the client origins. Never use real sensitive applicant information before legal/privacy review and secure private-file handling exist.

For Android release, set the final application ID, signing configuration and keystore outside source control. For iOS, build on macOS with Xcode and configure bundle ID, signing team/profiles, privacy disclosures and capabilities. FCM/APNs setup and distribution signing are not part of this snapshot.
