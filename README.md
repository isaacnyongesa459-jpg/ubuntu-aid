# UBUNTU AID

**Humanity Begins When We Care for One Another.**

Ubuntu Aid is a Premium Emerald humanitarian-assistance platform scaffold: a responsive React/Vite/TypeScript web client, a FastAPI/SQLAlchemy backend, and a Flutter/Dart mobile client. The palette is emerald `#123F32`, champagne gold `#D4AF62`, warm ivory `#F6F7F4`, white `#FFFFFF`, and dark `#101B18`.

> **Pre-production software.** This repository is not an operating aid program and is not ready for real applicant, identity, medical, financial, donation, or payment data. Some connected API flows work locally, but verification, private file handling, email verification, complete administration, communications delivery, and payment processing are not implemented. No production service or regulatory approval is configured.

## Repository layout

- `src/`, `public/`: React web client, public/role-aware routes, PWA files, and GitHub Pages fallback.
- `backend/`: FastAPI v1 API, SQLAlchemy entities, Pydantic schemas, Alembic migrations, Docker image, and API tests.
- `mobile/`: Flutter app source, API client, secure token storage, and widget test. Android/iOS runner directories are not generated in this snapshot.
- `docs/architecture.md`, `TODO.md`: system boundaries, delivered work, and open prerequisites.

## Run locally

Web (Node.js and pnpm):

```sh
pnpm install --frozen-lockfile
pnpm dev --host 0.0.0.0 --port 3000 --strictPort
pnpm build
GITHUB_PAGES=true pnpm build
```

To point the web build at an API, set the browser-safe build variable `VITE_API_BASE_URL` to a complete versioned API URL such as `https://your-api.example/api/v1`. It is embedded in the static bundle; **never put credentials or private keys there**. Leave it unset to use the explicitly labeled local demonstration. Configure CORS on the API to allow the exact website origin.

Backend (Python 3.12 recommended):

```sh
cd backend
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Set a unique random JWT_SECRET (at least 32 characters) before using authentication.
alembic upgrade head
uvicorn app.main:app --host 0.0.0.0 --port 8000
pytest -q
```

The default database is local SQLite for development. `DATABASE_URL` supports PostgreSQL using the installed psycopg driver, for example `postgresql+psycopg://...`; production Neon connectivity, TLS/network rules, backups and migrations have not been tested/configured. Admin accounts are not self-registered and require secure out-of-band provisioning.

Flutter (Flutter/Dart SDK required):

```sh
cd mobile
flutter create --platforms=android,ios .
flutter pub get
flutter analyze
flutter test
flutter run --dart-define=API_BASE_URL=https://your-api.example/api/v1
```

The client uses the same `/api/v1` contracts and stores both access and refresh tokens in platform secure storage. The Dart toolchain was not available in the scaffold environment, so analysis/tests and Android/iOS builds have not been run. Follow [the mobile setup guide](mobile/README.md) before app distribution.

## Current connected API scope

Implemented API routes cover account register/login/refresh/logout/me, categories, approved public request discovery, applicant request submission/listing, helper contact-interest creation, applicant consent recording, consent-gated private messages, saved requests, notifications, complaints, a protected pending moderation queue, and a donation-history read endpoint. Payments fail closed: donation initiation never sends an STK push or marks a payment successful. Categories are seeded by Alembic migration. Request publication is blocked unless an applicant is marked privately verified; the current repository does not provide identity-evidence upload or verification-review tooling, so no normal user flow can yet achieve that state.

The web and mobile clients are scaffolds, not complete operational workspaces. Public stories omit account email and private documents. Applicant consent is enforced before private messaging; email/WhatsApp delivery is not connected, and the channel choice is a recorded consent value rather than automatic disclosure of contact details.

## Deployment status and prerequisites

- **GitHub Pages:** source workflow and `/ubuntu-aid/` base-path/fallback are included. Pages must be enabled with GitHub Actions in the target repository and the workflow must complete before a public URL is claimed.
- **Render:** `render.yaml` and a `$PORT`-aware Docker image are templates only. No Render service has been created.
- **Neon:** use a private PostgreSQL database URL in the hosting secret store. No database has been created or connected.
- **Secrets and operations:** configure `JWT_SECRET`, exact `CORS_ORIGINS`, provider credentials only when reviewed, monitoring, backups, retention, incident response, and migrations. Do not commit `.env` files or secrets.
- **Privacy/legal/payments:** obtain Kenyan Data Protection Act 2019/privacy review, determine lawful basis/consent and data-controller obligations, and secure appropriate licensed payment arrangements and regulatory approvals before accepting/disbursing funds. Daraja, email, WhatsApp, and FCM are not connected. No KSh 200 promotional credit is automatically granted.

GitHub Actions run the web Pages build, backend tests/migration checks and Flutter analysis/tests when code is pushed. A green workflow does not imply production readiness or external-service provisioning.
