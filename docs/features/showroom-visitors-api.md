# Showroom visitors API (retired)

**Retired by ADR-116 (2026-12-05).** The counts API (`POST/GET /api/showroom/visits`, `GET /api/showroom/summary`) and the shared `SHOWROOM_API_KEY` are gone. Visitor counts now come from the customers logged one by one: see **docs/features/showroom-leads.md** for the salesmen's app (`/lead`), its API (`/api/showroom/pair`, `/api/showroom/leads`) and the admin insights. The ADR-105 history stays in DECISIONS.md.
