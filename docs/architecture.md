# UBUNTU AID — Architecture and delivery boundaries

## Product purpose and brand

Ubuntu Aid is intended to connect people experiencing financial difficulty with compassionate helpers. Public stories are anonymous by default; applicants must be privately verified before a real request can be published, and private contact sharing requires explicit applicant consent. Brand: Premium Emerald—deep emerald `#123F32`, champagne gold `#D4AF62`, warm ivory `#F6F7F4`, white `#FFFFFF`, dark `#101B18`; calm, trustworthy, modern and humane.

## Implemented repository scope

- **Web:** React 18, Vite, TypeScript, Tailwind and React Router; responsive public and role-aware route screens. A local demonstration mode is explicitly identified. With `VITE_API_BASE_URL`, the client uses the authenticated API for registration/login, approved request discovery, applicant request submission/listing, helper interest, and contact consent boundaries. Browser access and rotating refresh tokens are held in memory only. The PWA manifest, service worker, generated install assets, and GitHub Pages base-path fallback/workflow are present. The browser client is a scaffold; helper/applicant/admin subroutes are not all backed by real server workflows.
- **Mobile:** Flutter/Dart source, typed API models/client, role-aware navigation, platform secure storage for access and refresh tokens, request submission, contact consent UI and widget test. The Dart/Flutter toolchain was absent; no analysis, test or device build result is claimed. The Android/iOS runner scaffolding is not generated.
- **Backend:** FastAPI `/api/v1`, Pydantic validation, SQLAlchemy entities, Argon2 hashing, short-lived access JWTs, rotating/revocable refresh tokens, role guards, audit entries for selected actions, public-approved-only request listing, applicant/helper/admin endpoints, and API tests. PostgreSQL support and a Render Docker template exist; no production service is configured. Alembic creates the relational schema and seeds default categories.
- **Data model:** includes users, profiles, verification metadata, categories, requests, supporting-document metadata, contact requests, private messages, saved requests, donations/payment transactions, refunds/disbursements, direct assistance, notifications, complaints, promotions, and audit logs. This is schema coverage, not proof that each lifecycle is complete or production-hardened.

## Request lifecycle and privacy boundaries

A request is created as `pending`; public discovery returns only `approved` records. An administrator attempting approval is rejected unless the applicant profile's verification state is `verified`. This repository has no identity submission, private document upload/storage/access controls, applicant-verification review endpoint, or admin verification interface, so the verification prerequisite must be integrated before any live publishing workflow. Do not change the gate merely to make demos publish.

Public request payloads contain the title, story, amount, broad region, category ID and status—not account email, phone, precise residential address, private document keys or identity evidence. Helper interest creates a private pending contact request. The applicant may approve/decline and select a channel. Private platform messages are accepted only after approval. No email/WhatsApp is sent and no contact value is disclosed by the current implementation.

The web refresh token is in-memory only and is lost on reload; Flutter stores both tokens using `flutter_secure_storage`. JWT secret configuration is required. No rate limiter is implemented. There is no verified-email flow, CSRF-protected cookie session (the web uses bearer tokens), anti-abuse/duplicate-account system, complete account suspension workflow, immutable/tamper-evident audit service, backup/restore process, data-subject request workflow, or security penetration test. These are production blockers, not implied features.

## Payments and promotional credits

Donation initiation deliberately fails closed, even if provider variables are set; no Daraja adapter, signed callback validation, provider-status verification, receipt, reconciliation UI, refund/disbursement workflow, licensed collection arrangement or regulatory approval is in place. An STK initiation must never be treated as settlement. The data model has separate donation/transaction/refund/disbursement records; this does not mean they are operational. No unregulated wallet exists. No KSh 200 credit is automatically granted; promotion models are inert and campaign eligibility, anti-fraud, budget controls, terms and approvals are not implemented.

## Target deployment (not provisioned)

The requested topology is GitHub Pages at `https://isaacnyongesa459-jpg.github.io/ubuntu-aid/`, Render for FastAPI, and Neon PostgreSQL. The web Pages workflow builds with the correct `/ubuntu-aid/` base path. The Pages route fallback, Render Blueprint, runtime-port-aware Dockerfile and CI definitions are source configuration only. Pages, Render, Neon, API variables, CORS, secrets, domain, monitoring, backups and migrations have not been configured or exercised against external services. No deployment URL should be presented as live until the actual provider workflow succeeds.

## Required legal, privacy and operational review

Before real records are collected, obtain Kenyan privacy/legal review for the Data Protection Act 2019 and applicable requirements, define lawful purposes, retention/deletion, data-subject rights, controller/processor roles, consent, breach response and access logging, and implement technical/organizational safeguards. Before accepting/disbursing money, obtain appropriate licensed payment-provider/collection arrangements and approvals. Use private object storage with file type/size validation, malware scanning, short-lived signed access, access auditing, and retention controls before introducing identity documents.

## Repository layout

```text
src/                     React/Vite public and role-aware screens
public/                  PWA manifest, service worker, icons, Pages fallback, route manifest
backend/app/api/          FastAPI route handlers
backend/app/models/       SQLAlchemy entities
backend/alembic/          versioned relational migrations and seeded categories
backend/tests/            API tests
mobile/lib/               Flutter application and typed API adapter
mobile/test/              Flutter widget tests
.github/workflows/        Pages deployment and web/backend/mobile CI
render.yaml               Unprovisioned Render service template
TODO.md                   Delivered outcomes and remaining gates
```
