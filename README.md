# ASHA Awaaz (आशा आवाज़)

ASHA Awaaz is an offline-first hackathon prototype for ASHA workers to record a patient's visit by voice or text, review the extracted details, apply transparent triage rules, and track follow-ups. It is a paperwork and triage aid, **not a diagnostic or treatment tool**.


ASHA Awaaz (आशा आवाज़)

<p align="center">
  <a href="https://asha-dhadkan.onrender.com">
    <img src="https://img.shields.io/badge/🚀_Live_Demo-Visit_App-16A34A?style=for-the-badge" alt="Live Demo">
  </a>
  <a href="https://youtu.be/RYdZ3pwIXCY">
    <img src="https://img.shields.io/badge/▶_YouTube-Watch_Demo-FF0000?style=for-the-badge" alt="YouTube Demo">
  </a>
  <a href="https://github.com/07rathore/ASHA-Dhadkan">
    <img src="https://img.shields.io/badge/GitHub-Source_Code-181717?style=for-the-badge&logo=github" alt="GitHub">
  </a>
</p>


## Problem and solution

Community health workers may need to record visits with limited connectivity and limited time for typing. ASHA Awaaz keeps the existing voice-first flow, provides a text fallback, saves records locally, and synchronizes them to an Express/SQLite service when a connection is available. PHC staff can review weekly activity and receive live alerts for newly synchronized high-risk records.

## Architecture

```mermaid
flowchart LR
  A[ASHA PWA<br/>HTML / CSS / JavaScript] -->|voice or text| B[Hindi and dialect parser]
  B --> C[Rule-based risk engine]
  C --> D[LocalStorage records<br/>IndexedDB sync queue]
  D -->|online batch sync| E[Express API]
  E --> F[(SQLite database)]
  F --> G[PIN-protected PHC dashboard]
  E -->|Server-Sent Events| G
  B -. optional, configured only .-> H[Anthropic transcript parsing]
```

## Quick start with Docker

Requirements: Docker Engine/Desktop with the Compose plugin.

```powershell
Copy-Item .env.example .env
# Set PHC_PIN in .env to a demo PIN of your choice before sharing the dashboard.
docker compose up --build
```

Open:

- ASHA app: <http://localhost:8080/>
- PHC dashboard: <http://localhost:8080/dashboard.html>
- Health check: <http://localhost:8080/api/health>

The first server start seeds 25 fictional records when the database is empty. The SQLite file is stored in the Compose-managed `asha_data` volume and survives container recreation. `docker compose down` keeps the volume. **`docker compose down -v` deletes it.**

To run without Docker, use Node.js 22 or newer:

```powershell
Copy-Item .env.example .env
npm ci
npm start
npm test
```

The `seed` script only adds demo data to an empty database:

```powershell
npm run seed
```

## Demo walkthrough

1. Open the ASHA app and enter a worker name and village when prompted.
2. Try a demo phrase or type a record in the text fallback, then review and confirm the extracted fields.
3. Use the offline demo control to save a record without sending it; turn it off and use **Sync now** when online.
4. Open `/dashboard.html`, enter `PHC_PIN`, and view the weekly report. Submit a new high-risk record from the ASHA app to see the alert appear on the already-open dashboard.
5. To reset the backend demo data, stop the app and remove/recreate the database volume only if you intend to erase all saved records.


## Features: real vs. simulated

| Feature | Status in this prototype |
|---|---|
| Record capture, text fallback, local field review, and read-back | Implemented in the browser app |
| Browser speech recognition and speech output | Uses the browser Web Speech APIs. Recognition support and language accuracy vary; recognition generally needs internet and an HTTPS/localhost origin. Text entry remains available. |
| Offline record saving | Implemented with browser storage; a sync queue uses IndexedDB with a localStorage fallback. |
| Synchronization and duplicate-safe server writes | Implemented through the Express `/api/sync` endpoint and SQLite record IDs. |
| Weekly KPIs, risk distribution, follow-ups, symptoms, and ASHA totals | Calculated from SQLite and shown on the PHC dashboard. |
| New high-risk alerts | Real-time SSE between this app's server and connected dashboards after a record syncs. It does **not** contact a real PHC or emergency service. |
| PHC referral | A printable demo slip only; no referral is transmitted. |
| Risk assessment | Deterministic local rules are authoritative. No diagnosis, medication, or dosage recommendations are generated. |
| Anthropic transcript enhancement | Optional and disabled without `ANTHROPIC_API_KEY`. Not required for the core parser or risk assessment. |
| CardioSense AI | Not implemented; the existing hook returns no model result. |

## Rule-based triage and safety

The risk engine uses explicit rules, including elevated/severe BP, chest symptoms, danger signs, pregnancy with BP at or above 140 systolic or 90 diastolic, and newborn fever or feeding difficulty. Rules and thresholds are prototype behavior, not clinical guidance. Numeric blood sugar can be captured for the record but does not produce a diagnosis or treatment advice.

The mandatory message reminds users that this is not medical advice and to contact a PHC. Clinical review is required before any real-world use. Do not rely on this prototype for emergencies or clinical decisions.

## Environment variables

Copy `.env.example` to `.env`; all values have development defaults.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | Express HTTP port |
| `DB_PATH` | `./data/asha-awaaz.db` | SQLite file path; Compose uses `/app/data/asha-awaaz.db` |
| `PHC_PIN` | `1234` | PIN required for PHC API access and dashboard data/SSE |
| `SEED_DEMO` | `true` | Add the 25 fictional records at startup only if the database is empty |
| `ANTHROPIC_API_KEY` | empty | Optional transcript parsing enhancement; may incur provider charges and sends the transcript to Anthropic |

Change the demo PIN before exposing the service. This prototype does not provide production-grade user accounts, role management, TLS termination, or PHI compliance controls.

## Dependencies and cost

- **Node.js 22+**, Express, and `better-sqlite3` run the API and local database.
- The client uses browser-provided Web Speech, IndexedDB, LocalStorage, and Service Worker APIs; no frontend build system is required.
- Core app and rule-based parser require no paid API. Local hosting has no software charge, but requires a device/server and storage.
- Browser speech recognition may use a browser/vendor service and requires connectivity in common browsers.
- Optional Anthropic parsing is billed by Anthropic according to its current model pricing. It is off unless a key is configured; avoid sending identifiable health information to a third party without appropriate authorization.

## Verification

```powershell
npm test
docker compose config
```

The tests cover parser/date rules, deterministic risk behavior, demo data shape, dashboard summaries, SQLite persistence, PHC PIN protection, idempotent API sync, and SSE high-risk events.

## Known limitations

- Hindi/Hinglish/Bhojpuri/Maithili parsing is dictionary/rule based and can miss or mishear local phrasing. Always review the captured record.
- Browser speech recognition is browser-dependent and is not an offline speech-to-text engine.
- There is no multi-user identity/access control beyond the shared PHC PIN, and the sample PIN is not suitable for public deployment.
- The optional LLM parser is not part of risk scoring and may be unavailable, slow, or charge per request.
- This is a demo using fictional seed data and prototype triage thresholds, with no connection to government health systems, emergency services, or a real PHC.
