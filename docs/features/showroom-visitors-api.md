# Showroom visitors API (for the Android app)

**ADR-105** · Base URL: `https://artifexfurniturebd.com` · JSON only · never cached

The app sends **how many visitors each salesman served today**. The server records them against **today's date in Dhaka (UTC+6), which the server decides**: the app never sends a date. A wrong phone clock or an edited request can't write to another day. Corrections to past days are made by the admin in **Admin → Showroom → Edit day**.

## Authentication

Every request carries the API key in a header:

```
Authorization: Bearer <SHOWROOM_API_KEY>
```

The owner gives the key to the app developer privately. Never put it in a public repository or a URL. To rotate the key, change `SHOWROOM_API_KEY` on the server; the old key stops working at once.

| Status | Meaning |
|---|---|
| 401 | Key missing or wrong |
| 503 | The server has no key configured yet |

## POST `/api/showroom/visits`: record today's counts

```json
{
  "mode": "merge",
  "entries": [
    { "salesman": "Karim", "visitors": 12 },
    { "salesman": "Rahim", "visitors": 7 }
  ]
}
```

| Field | Rules |
|---|---|
| `entries` | 1–50 items, each `{ salesman, visitors }` |
| `salesman` | 1–60 characters. Spaces are tidied and matching ignores case ("karim" = "Karim"). The same name twice in one request is refused. |
| `visitors` | Whole number 0–10 000: that salesman's **total for today so far** (not "+1") |
| `mode` | `"merge"` (default) updates only the salesmen sent and keeps the others. `"replace"` makes this list the whole of today and removes salesmen not in it. |
| `date` | **Not allowed.** The server uses today in Dhaka; a body with `date` gets `400`. |

Sending the same salesman again **updates** today's number for them. Retrying a request after a network error is therefore safe: the result is the same.

Success: `200`, with today as stored:

```json
{
  "date": "2026-12-03",
  "total": 19,
  "entries": [
    { "salesman": "Karim", "visitors": 12 },
    { "salesman": "Rahim", "visitors": 7 }
  ]
}
```

| Status | Meaning | Body |
|---|---|---|
| 400 | Invalid input | `{ "error": "...", "issues": [{ "path": "entries.0.visitors", "message": "..." }] }` |
| 413 | Body larger than 16 KB | |
| 500 | Not saved; retry | |

```bash
curl -X POST https://artifexfurniturebd.com/api/showroom/visits \
  -H "Authorization: Bearer $SHOWROOM_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"entries":[{"salesman":"Karim","visitors":12},{"salesman":"Rahim","visitors":7}]}'
```

## GET `/api/showroom/visits`: read a day

`GET /api/showroom/visits` returns today. `?date=YYYY-MM-DD` reads an earlier day (reading only; at most 400 days back, not in the future).

```json
{ "date": "2026-12-03", "total": 19, "entries": [ ... ], "updatedAt": "2026-12-03T09:41:00.000Z" }
```

## GET `/api/showroom/summary`: the numbers for the app's home screen

```json
{
  "date": "2026-12-03",
  "today":     { "value": 19,  "previous": 25,  "change": -24 },
  "yesterday": { "value": 25,  "previous": 18,  "change": 39 },
  "thisMonth": { "value": 62,  "previous": 70,  "change": -11 },
  "lastMonth": { "value": 640, "previous": 590, "change": 8 },
  "thisYear":  { "value": 7120, "previous": 6400, "change": 11 },
  "lastYear":  { "value": 6950, "previous": 0,    "change": null }
}
```

`change` is the % change against the comparison period, and is `null` when that period had no visitors.

| Card | `value` | `previous` |
|---|---|---|
| `today` | today | yesterday |
| `yesterday` | yesterday | the day before |
| `thisMonth` | 1st of this month to today | the same days of last month |
| `lastMonth` | all of last month | all of the month before |
| `thisYear` | 1 January to today | the same days of last year |
| `lastYear` | all of last year | all of the year before |

## Leads (ADR-112)

Individual visitor leads (who, what for, outcome, follow-ups) have their own endpoints, documented in [showroom-leads.md](showroom-leads.md). A lead's head count is added to its salesman's count for the day automatically, so an app that logs leads should not also send those people through `POST /api/showroom/visits`. A count sent here can't go below that salesman's leads for the day.
