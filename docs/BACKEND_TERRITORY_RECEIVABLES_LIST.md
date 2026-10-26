# Backend requirements: Territory receivables customer list (mobile)

**Audience:** Backend / ERP Analysis team  
**Mobile app:** Printechs ERP (Expo) — Receivables dashboard → tap territory bar (e.g. **Riyadh**) → **full AR customer list** for that territory only  
**Related today:** `erp_analysis.receivables.get_territory_receivables`, fallback widget `receivables_overdue_customers_table`  
**Date:** 2026-03-26  

---

## 1. Business goal

When a user taps a **territory** on the Receivables dashboard, mobile must show:

- **All customers** in that territory with **open receivables** (full AR — not overdue-only).
- Two logical groups in the UI: **Overdue** and **Current (not yet due)**.
- Per row (minimum): **customer id**, **customer display name**, **outstanding (total due)**, **overdue amount**.
- **Fast first screen** (target **&lt; 3 seconds** for first page on typical sites); **pagination** for large territories (100–500+ customers).

**Customer 360 / statement / invoice detail** loads **only when the user taps one customer** — not in this API.

---

## 2. Current problem (why mobile is slow or incomplete)

| Issue | Impact |
|--------|--------|
| `get_territory_receivables` often **slow** or **times out** (mobile waits up to ~55s before fallback). | Long “Loading receivables…” spinner. |
| On failure/empty, mobile falls back to **`receivables_overdue_customers_table`**. | UI shows **“overdue list only (full AR API unavailable)”** — **missing current-only customers** and incomplete totals. |
| Response may include **heavy fields** (full aging objects, extra joins) not needed for list. | Large JSON, slow serialization and transfer. |
| No **stable pagination contract** documented for mobile. | All-or-nothing load. |

Mobile **must not** rely on overdue-only widget as the primary source once this API is available.

---

## 3. Recommended approach

**Option A (preferred):** New method **`get_territory_receivables_list`** — list-optimized, paginated, slim payload.  
**Option B:** **V2** of existing `get_territory_receivables` with `mode=list`, same contract below.

Keep existing method for backward compatibility until mobile switches.

**Suggested path:**

```text
/api/method/erp_analysis.receivables.get_territory_receivables_list
```

---

## 4. Functional requirements

### 4.1 Scope of data

- **Company:** Required (or default from user session / Access Profile), must match Receivables dashboard.
- **Territory:** Required — exact territory name as on Customer / Sales Invoice (e.g. `Riyadh`).
- **Customers included:** All customers with **outstanding &gt; 0** (company currency), assigned to that territory per **same rules as desk Receivables / territory AR report**.
- **Amounts (per customer):**
  - `outstanding` — total open AR (overdue + current).
  - `overdue` — portion past due per desk rules.
  - `current` — `max(0, outstanding - overdue)` (or explicit field from ledger).
- **Optional but useful for list UI:** `days_overdue` (max or primary bucket), `oldest_due_date` — only if cheap to compute in list query.

### 4.2 Exclusions

- Do **not** include territory **aggregate** rows as customers.
- Do **not** include customers with **zero** outstanding (unless `include_zero=false` is default).
- Do **not** return Customer 360, statement lines, SI/PE lists, or PDF hints in this API.

### 4.3 Alignment with desk

Totals for a territory should **reconcile** with:

- Territory bar / KPI on Receivables dashboard (same company, same as-of date).
- Desk “customers in territory” AR view (allow small rounding tolerance).

Document any intentional difference (e.g. credit notes, unallocated payments).

---

## 5. API contract

### 5.1 Request (GET or POST — match other `erp_analysis.receivables.*`)

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `company` | string | Yes* | Company name (*or server default for logged-in user). |
| `territory` | string | Yes | Territory name (e.g. `Riyadh`). |
| `limit` | int | No | Page size; default **50**, max **100**. |
| `offset` | int | No | Default **0**. |
| `sort` | string | No | `outstanding_desc` (default), `overdue_desc`, `name_asc`. |
| `as_of_date` | date (ISO) | No | Default **today**; must match dashboard if passed from mobile. |
| `include_summary` | bool | No | Default **true** on first page (`offset=0`) only. |

Mobile will call with `sort=overdue_desc` or `outstanding_desc` depending on UX (today: amount desc).

### 5.2 Response shape

```json
{
  "message": {
    "meta": {
      "company": "Printechs",
      "territory": "Riyadh",
      "currency": "SAR",
      "as_of_date": "2026-03-26",
      "total_customers": 194,
      "limit": 50,
      "offset": 0,
      "has_more": true,
      "summary": {
        "total_outstanding": 3558200.0,
        "total_overdue": 2062777.0,
        "total_current": 1495423.0
      }
    },
    "customers": [
      {
        "customer_id": "CUST-0001",
        "customer_name": "LANDMARK ARABIA CO.",
        "outstanding": 403375.15,
        "overdue": 244905.0,
        "current": 158470.15,
        "days_overdue": 45,
        "territory": "Riyadh"
      }
    ]
  }
}
```

**Field aliases (accept on read for migration):**  
`customer` → `customer_id`; `party` / `party_name`; `outstanding_amount`, `overdue_amount`, `balance`.

### 5.3 Pagination rules

- `customers` length ≤ `limit`.
- `has_more`: true if `offset + len(customers) < total_customers`.
- `summary` on **offset=0** only (full territory totals, not just page totals).
- Page 2+ may omit `summary` or repeat same totals (mobile uses first page summary).

### 5.4 Performance SLAs (targets)

| Metric | Target |
|--------|--------|
| First page (`limit=50`) | **p95 &lt; 3s** server time |
| Full territory 200 rows | **p95 &lt; 8s** via pagination (4 pages), not one 200-row query |
| Payload size first page | **&lt; 100 KB** JSON (slim fields only) |

### 5.5 Errors

| HTTP / `exc_type` | When |
|-------------------|------|
| 403 | Access Profile denies territory or company. |
| 400 | Missing/invalid `territory` or `company`. |
| 200 + empty `customers` | Valid — no open AR in territory. |

Return **actionable message** string for mobile (not only generic 417).

---

## 6. Security & Access Profile

- Same permission model as **`get_receivables_dashboard`** / existing territory receivables.
- User must only see territories allowed on their Access Profile / scope.
- Filter customers by **company** and **territory** server-side — never return other territories.

---

## 7. Mobile integration plan (after backend ships)

Mobile will:

1. On territory tap, call **`get_territory_receivables_list`** with `limit=50`, `offset=0`, `include_summary=true`.
2. Render **Overdue** / **Current** sections from `overdue` & `current` per row.
3. Show header **Total due / Overdue / Current** from `meta.summary` (validate against `territory_card_total` from dashboard when present).
4. **Load more** / infinite scroll: `offset += limit` until `has_more=false`.
5. **Stop** using overdue-only widget as primary path when this API succeeds.
6. On row tap → existing **`get_customer_360`** (single customer) — unchanged.

### 7.1 Field mapping (mobile today)

Mobile list normalizer already understands (see `territoryReceivablesAllToRows`):

| Backend field | Mobile use |
|---------------|------------|
| `customer_id` / `customer` | Navigation to Customer 360 |
| `customer_name` | List label |
| `outstanding` | Total due per row, sorting |
| `overdue` | Overdue section, amount column |
| `days_overdue` | Subtitle “N days overdue” |
| `currency` | Formatting |

---

## 8. Non-goals (this API)

- Customer statement PDF / WhatsApp SOA.
- Per-customer invoice listing or payment listing.
- YTD sales / collection charts.
- Bulk Customer 360 for all customers in territory.

---

## 9. Optional phase 2 (nice to have)

| Feature | Benefit |
|---------|---------|
| `GET` cache key / `etag` per `company+territory+as_of_date` | Mobile disk cache, faster repeat visits. |
| `search` query param (prefix on customer name) | Server-side search for 500+ customers. |
| `bucket` filter (`overdue_only` / `current_only`) | Optional UI filters without new endpoints. |

---

## 10. Acceptance tests (backend QA)

Use company **Printechs**, territory **Riyadh** (adjust to your data):

1. **Count:** `total_customers` matches desk export for open AR in Riyadh (±0).
2. **Summary:** `total_outstanding` ≈ sum of row `outstanding` across **all pages** (± rounding).
3. **Overdue + current:** For each row, `outstanding ≈ overdue + current` (±0.01).
4. **LANDMARK (or known customer):** Row present with overdue/outstanding matching desk SOA outstanding total (same as-of date).
5. **Pagination:** Page1 `has_more=true` when &gt;50 customers; last page `has_more=false`; no duplicate `customer_id` across pages.
6. **Performance:** First page &lt; 3s on production-like DB with cold cache (document actual).
7. **403:** User without Receivables access gets clear error.

---

## 11. Postman example

```http
GET /api/method/erp_analysis.receivables.get_territory_receivables_list
  ?company=Printechs
  &territory=Riyadh
  &limit=50
  &offset=0
  &sort=overdue_desc
  &include_summary=1
Authorization: Bearer <token>
```

---

## 12. Migration / deprecation

| Method | After go-live |
|--------|----------------|
| `get_territory_receivables_list` | **Primary** for mobile territory drill list. |
| `get_territory_receivables` | Keep for other consumers; optimize or delegate to list internally. |
| `printechs_utility.receivables.get_territory_receivables` | Legacy; mobile may remove call after list API stable. |
| Dashboard widget `receivables_overdue_customers_table` | **Fallback only** when list API unavailable. |

---

## 13. Open questions for backend

1. Single SQL view vs aggregated from GL / Sales Invoice outstanding — which matches desk today?
2. Max customers per territory expected in production (size pagination defaults)?
3. Should `as_of_date` follow **posting date** or **reporting date** from Receivables dashboard filters?
4. Credit limit / customer group on list row — needed or omit for v1?

---

**Contact:** Mobile team will wire `optimizedApis.getTerritoryReceivablesList` once method name and response are confirmed in staging.

---

## 14. Live API (implemented — mobile wired)

**Method:** `erp_analysis.receivables.get_territory_receivables_list`

**GET example:**

```http
GET /api/method/erp_analysis.receivables.get_territory_receivables_list?company=Printechs%20Advanced%20Printing%20Trading%20Co.&territory=Riyadh&limit=50&offset=0&sort=overdue_desc&include_summary=1
Authorization: Bearer <access_token>
```

**POST body:**

```json
{
  "company": "Printechs Advanced Printing Trading Co.",
  "territory": "Riyadh",
  "limit": 50,
  "offset": 0,
  "sort": "overdue_desc",
  "as_of_date": "2026-10-26",
  "include_summary": true
}
```

**Sample response (trimmed):** see backend handoff — `message.meta.summary`, `message.customers[]` with `customer_id`, `outstanding`, `overdue`, `current`, optional `days_overdue`.

**Mobile behavior (aligned with backend):**

1. **Primary:** `get_territory_receivables_list` — first request `limit=50`, `offset=0`, `include_summary=1` (list paints immediately).
2. **Background:** If `meta.has_more`, fetch remaining pages (up to 500 rows) without blocking first paint.
3. **Fallback:** `get_territory_receivables` (server fast path) only when list API returns empty/null.
4. **Last resort:** `receivables_overdue_customers_table` widget **only** when both APIs fail — never while list/legacy is in flight.
5. **Parallel race:** On drill open, mobile calls **list page 1** and **`get_territory_receivables`** at the same time; whichever returns customer rows first paints the list (~12s max wait before overdue fallback).
6. **List HTTP:** GET and POST for `get_territory_receivables_list` run in parallel (10s each), not sequential 25s+25s.
7. **Cache:** Last successful territory drill is shown instantly for 5 minutes while revalidating in the background.

After backend deploy: restart bench; if the app still spins, clear Expo/metro cache (`expo start -c`) or reinstall the dev build.
