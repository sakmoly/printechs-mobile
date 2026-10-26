# Home + Sales dashboards — load time (backend + mobile)

## What the user sees

**Main (Home)** and **Sales Dashboard** often show a loading state for several seconds on first open, or after changing period/territory. Mobile already caches boards on disk (≈5 min) and prefetches after login; **cold server responses** are still the usual bottleneck.

---

## What mobile calls today

| Step | API | When |
|------|-----|------|
| 1 | `get_my_access` | Login — company + territories |
| 2 | `get_mobile_bootstrap` | App start — widget **layout** only |
| 3 | **`get_dashboard_board_data`** | **One batch** per board (`home`, `sales_overview`) |
| 4 | `get_dashboard_widget_data` | **Fallback only** — per widget missing/empty in batch |
| 5 (avoid) | `get_complete_dashboard_data` | Legacy LY enrich if KPI has no `previous` / `change_pct` |

Full contract: [MOBILE_DASHBOARDS_API.md](./MOBILE_DASHBOARDS_API.md).

Mobile timeouts: board batch **90s**; widget POST with GET fallback.

---

## Backend: highest impact

### 1. Fast cached `get_dashboard_board_data`

- Cache key: `(dashboard_id, company, from_date, to_date, period, territory, show_ly, view_all_sales)`.
- Target: **&lt;3s warm**, **&lt;15s cold** for `home` and `sales_overview`.
- Mobile sends `refresh=1` only on pull-to-refresh.

### 2. Return **all** root widgets in one payload

Empty or missing keys force **N extra widget API calls** (slow + server load).

#### `dashboard_id=home` — expected widget keys (mobile catalog)

| Key | Purpose |
|-----|---------|
| `home_total_sales_kpi` | Total sales KPI |
| `home_total_receivables_kpi` | Receivables KPI |
| `home_total_inventory_kpi` | Inventory KPI |
| `home_total_purchases_kpi` | Purchases KPI |
| `home_total_payables_kpi` | Payables KPI |
| `home_gross_profit_kpi` | Gross profit KPI |
| `home_gp_margin_kpi` | GP margin KPI |
| `home_current_ratio_kpi` | Current ratio |
| `home_operating_cash_flow_kpi` | Operating cash flow |
| `home_net_profit_kpi` | Net profit |
| `home_sales_health` | Sales health gauge |
| `home_receivables_health` | Receivables health |
| `home_inventory_health` | Inventory health |
| `home_payables_health` | Payables health |
| `home_trend_overview` | Trend chart |
| `home_quick_insights` | Insights list |
| `home_recent_activities` | Recent activity |

Aliases in mobile: see `src/screens/home/homeWidgetCatalog.ts` — server may use alias keys if Desk names differ, but **each catalog slot must have non-empty data**.

#### `dashboard_id=sales_overview` — expected widget keys

| Key | Purpose |
|-----|---------|
| `sales_total_kpi` | Net / YTD sales |
| `sales_orders_kpi` | Open SO count (KPI) |
| `sales_gp_kpi` | Gross profit |
| `sales_cogs_kpi` | COGS |
| `sales_gp_margin_kpi` | GP % |
| `sales_active_customers_kpi` | Active customers |
| `sales_returns_kpi` | Returns |
| `sales_trend_line` | Trend line |
| `sales_by_territory` | Territory ranking |
| `sales_by_division` | Division ranking |
| `sales_by_salesperson` | Salesperson ranking |
| `sales_management_attention` | Attention cards |

Aliases: `src/screens/sales/salesWidgetCatalog.ts`.

**Acceptance:** Metro log `[board-data] home Nms W widgets` with **W ≥ 10** (home) or **W ≥ 8** (sales) and **no long burst of widget fallbacks**.

### 3. Last year when `show_ly=1`

For sales-total KPIs, include at least one of:

- `previous` / `previous_year_value` on KPI or row
- `change_pct` / `change_percentage`
- Chart `value_ly` / summary `value_ly`

Otherwise mobile may call legacy **`get_complete_dashboard_data`** (up to 90s, now capped at 12s on mobile).

### 4. SQL / data layer

- YTD filters on indexed `(company, posting_date, territory)` (or pre-aggregated **`tabSalesDashBoard`**).
- Compute widgets **in parallel** inside the board handler, not strictly sequential.
- Avoid N+1 per widget to the same heavy table without shared cache inside the request.

---

## Backend verification (curl)

Replace `<site>`, `<token>`, `<company>`, dates:

```bash
curl -s -X POST "https://<site>/api/method/erp_analysis.api.get_dashboard_board_data" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "dashboard_id": "home",
    "company": "<company>",
    "from_date": "2026-01-01",
    "to_date": "2026-10-26",
    "period": "ytd",
    "show_ly": 1
  }'
```

Repeat with `"dashboard_id": "sales_overview"`.

Measure wall time and count keys under `message.widgets`.

---

## Mobile optimizations (already in app / recent)

| Change | Effect |
|--------|--------|
| Batch-first + disk cache | Instant paint when cache hit |
| Background prefetch (Home → Sales first) | Warms React Query after login |
| Home: priority vs deferred fallbacks | KPIs before trend/insights |
| Sales: priority KPIs + trend, defer Sales By | Faster “above the fold” |
| Skip legacy LY dashboard when KPI has `change_pct` | Fewer monolith calls |
| 12s cap on legacy LY enrich | Fail open instead of blocking |
| Open SO KPI reconcile after board idle | One less parallel heavy widget call |
| `[board-data] … ms` dev log | Prove batch vs fallback split |

---

## Access / config checklist

- [ ] `get_dashboard_board_data` and `get_dashboard_widget_data` whitelisted in Mobile App Profile
- [ ] `can_view` on both methods for sales/home roles
- [ ] Bootstrap lists widgets for `home` and `sales_overview` matching server keys
- [ ] Company on Access Profile matches ERP company name mobile sends

---

## When it is still slow after mobile changes

1. Compare curl batch duration vs app `[board-data]` log — if both high → **backend/cache/SQL**.
2. If curl is fast but app slow → missing keys → **widget key mismatch** or empty payloads → fix BA widget map.
3. If logs show many `[widget-ly]` warnings → add LY fields on KPI widgets in batch.
