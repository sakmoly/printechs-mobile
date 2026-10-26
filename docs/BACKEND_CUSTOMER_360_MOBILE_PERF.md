# Customer 360 — mobile load time (backend + mobile split)

## What the user sees

From **Receivables → customer**, the profile often shows **AR tiles immediately** (from list row or `get_customer_360`), while **Avg monthly sales / Avg monthly paid** and the **YTD trend table** appear later or stay as **—**.

That split is expected today: mobile still runs **extra enrichment** after `get_customer_360` unless the BA payload is complete.

---

## What mobile calls today

| Step | API / work | Typical cost if missing on BA |
|------|------------|-------------------------------|
| 1 | `erp_analysis.customer360.get_customer_360` | 1 round-trip (~1–3s) |
| 2 | Enrich: skip full statement if AR + sales authoritative | — |
| 3 | Enrich: `ensureCustomerChartsYtd` → live **Sales Invoice** + **Payment Entry** lists | **5–20s+** |
| 4 | Enrich: GP reconciliation from SI items (when GP ≈ 100%) | +2–10s |
| 5 | Enrich: `fetchAvgMonthlyPaid` / PE list for last payment | +2–8s |

Mobile now **streams** step 1 to the UI (`onPartial`) and skips statement when not needed. Averages still lag if step 1 omits fields and step 3 runs.

---

## Backend: highest-impact additions (recommended)

### 1. Complete `get_customer_360` receivables block

Ensure **`receivables`** includes (desk-aligned):

- `outstanding`, `overdue`, `current`
- `avg_monthly_sales` (YTD net sales ÷ months elapsed)
- **`avg_monthly_paid`** or **`monthly_receivable`** (YTD collections ÷ months elapsed) — mobile maps both names

**Acceptance:** Mobile shows both avg tiles right after step 1 with **no** SI/PE list calls.

### 2. Complete `charts` on the same response

Return YTD arrays (Jan → report month):

- `charts.months`, `charts.sales`, `charts.collection`
- Optional: `charts.sales_ly`, `charts.sales_growth_pct`

**Acceptance:** YTD trend table renders from BA only; mobile skips `fetchCustomerMonthlyTrend`.

### 3. Optional: `get_customer_360_summary` (drill-fast)

Light method for receivables drill only:

- Customer identity + receivables KPIs + avg fields + slim charts  
- No statement lines, no open invoice replay  
- Target **&lt; 1s p95**

Mobile would call summary on drill, full 360 on explicit refresh / period change.

### 4. Access Profile

`can_view` on `erp_analysis.customer360.get_customer_360` (and summary if added).

---

## Backend: not required if BA is complete

If `get_customer_360` already returns sales KPIs, both averages, and collection chart series, **no new endpoint is strictly required** — mobile will mostly stop live SI/PE enrichment (existing skip rules).

---

## Mobile (already done / ongoing)

- Trust ERP customer id from receivables list (no pre-flight `Customer.get`)
- Partial UI updates after BA normalize
- Skip customer statement when AR + sales authoritative
- Map **`monthly_receivable`** → avg monthly paid
- Prefer BA **`avg_monthly_sales`** over recomputing from chart while loading

---

## QA checklist (Landmark / Riyadh drill)

1. `get_customer_360` JSON includes `receivables.avg_monthly_sales` and `monthly_receivable` or `avg_monthly_paid`.
2. `charts.collection` length = months YTD with non-zero total where desk shows collections.
3. Mobile dev log: `Customer 360 normalized` shows `avgPaid` not null **before** `Customer charts YTD` log.
4. Profile avg tiles fill in **&lt; 3s** on 4G without waiting for `Customer charts YTD`.

---

## When slowness is backend vs mobile

| Symptom | Likely cause |
|---------|----------------|
| AR fast, avgs **—** until 10s+ | BA missing avg fields; mobile waiting on PE/SI enrich |
| Everything slow **&gt; 15s** | `get_customer_360` slow or 403; check Access Profile / SQL |
| Avg sales wrong but fast | BA vs chart formula mismatch (product), not perf |
| Second open fast | Mobile cache OK; first open still needs BA completeness |

**Bench restart** after BA deploy; mobile **`expo start -c`** if stale bundle.
