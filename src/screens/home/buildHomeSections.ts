/**
 * Group home board widgets into mockup sections.
 */

import type { DashboardWidgetDataResponse } from "../../api/dashboardWidgetData";
import type { MobileWidgetConfig } from "../../types/bootstrap";
import { normalizeWidgetType } from "../../widgets/types";
import { catalogItemMatchesBootstrap } from "../../utils/catalogBootstrapMatch";
import {
  isEmptyWidgetPayload,
  stampWidgetPayload,
  widgetPayloadHasNonZeroValue,
} from "../../utils/widgetPayload";
import {
  mergeHomeWidgetDefs,
  resolveCatalogPayload,
  resolveLayoutSlot,
  type HomeCatalogItem,
  type HomeLayoutSlot,
} from "./homeWidgetCatalog";
import {
  dedupeOverviewKpiByLabel,
  dedupeTerritoryKpiEntries,
  filterLegacyTerritoryCardKpis,
  hideTerritoryBreakdownWhenFiltered,
} from "../shared/dedupeWidgetEntries";
import { ALL_TERRITORIES } from "../../utils/dashboardTerritory";
import { applyKpiMetricsToPayload } from "../../utils/salesKpiEnrich";
import {
  blankHomeKpiForScopeMismatch,
  homeKpiLikelyCompanyWideLeak,
  readHomeTerritorySales,
} from "../../utils/homeKpiTerritorySanity";
import { pickWidgetKpiMetrics } from "../../utils/kpiFormat";
import { normalizeCatalogKey } from "../../utils/catalogBootstrapMatch";

export type HomeWidgetEntry = {
  key: string;
  label: string;
  sortOrder: number;
  widgetType: string;
  layout?: HomeLayoutSlot;
  sectionTitle?: string;
  payload: DashboardWidgetDataResponse;
};

function resolveSectionTitle(
  item: HomeCatalogItem | undefined,
  payload: DashboardWidgetDataResponse
): string | undefined {
  const fromMeta = payload.meta?.section_title?.trim();
  if (fromMeta) return fromMeta;
  const fromCfg = String(
    item?.config?.section_title || payload.config?.section_title || ""
  ).trim();
  return fromCfg || undefined;
}

const HOME_KPI_LAYOUTS: HomeLayoutSlot[] = [
  "business_kpi",
  "key_indicator",
  "health",
];

function createEmptyKpiPayload(
  item: HomeCatalogItem
): DashboardWidgetDataResponse {
  return {
    widget_key: item.key,
    widget_type: item.type || "KPI",
    label: item.label || item.key,
    config: item.config,
    rows: [],
    kpis: [],
    meta: { drillable: false, source: "widget_data" },
  };
}

export function buildHomeWidgetEntries(
  widgetDefs: MobileWidgetConfig[],
  widgetMap: Record<string, DashboardWidgetDataResponse | undefined>,
  options?: { selectedTerritory?: string }
): HomeWidgetEntry[] {
  const catalog = mergeHomeWidgetDefs(widgetDefs);
  const bootstrapKeys = widgetDefs.map((w) => w.key).filter(Boolean);
  const consumed = new Set<string>();
  const ordered: HomeWidgetEntry[] = [];

  for (const item of catalog) {
    const widgetTypeHint = normalizeWidgetType(item.type || "KPI");
    const slot = resolveLayoutSlot(item, item.key, widgetTypeHint);
    const hit = resolveCatalogPayload(widgetMap, item, consumed);
    if (!hit) {
      if (consumed.has(item.key.toLowerCase())) continue;
      if (
        slot &&
        HOME_KPI_LAYOUTS.includes(slot) &&
        catalogItemMatchesBootstrap(item, bootstrapKeys)
      ) {
        ordered.push({
          key: item.key,
          label: String(item.label || item.key),
          sortOrder: item.sort_order ?? 999,
          widgetType: widgetTypeHint,
          layout: slot,
          sectionTitle: resolveSectionTitle(item, createEmptyKpiPayload(item)),
          payload: createEmptyKpiPayload(item),
        });
      }
      continue;
    }
    const rawPayload = hit.payload as DashboardWidgetDataResponse;
    if (
      slot &&
      HOME_KPI_LAYOUTS.includes(slot) &&
      isEmptyWidgetPayload(rawPayload) &&
      catalogItemMatchesBootstrap(item, bootstrapKeys)
    ) {
      consumed.add(hit.mapKey.toLowerCase());
      ordered.push({
        key: item.key,
        label: String(item.label || item.key),
        sortOrder: item.sort_order ?? 999,
        widgetType: widgetTypeHint,
        layout: slot,
        sectionTitle: resolveSectionTitle(item, createEmptyKpiPayload(item)),
        payload: createEmptyKpiPayload(item),
      });
      continue;
    }
    const payload =
      HOME_KPI_LAYOUTS.includes(slot || "") ||
      normalizeWidgetType(rawPayload.widget_type || item.type || "") === "KPI"
        ? applyKpiMetricsToPayload(rawPayload)
        : rawPayload;
    consumed.add(hit.mapKey.toLowerCase());
    consumed.add(item.key.toLowerCase());
    for (const a of item.aliases || []) {
      consumed.add(String(a).toLowerCase());
    }

    const t = normalizeWidgetType(payload.widget_type || item.type || "");
    if (t === "LINK" || t === "HEADER") continue;

    const layoutSlot = resolveLayoutSlot(item, item.key, t);
    ordered.push({
      key: item.key,
      label: String(payload.label || item.label || item.key),
      sortOrder: item.sort_order ?? 999,
      widgetType:
        layoutSlot === "business_kpi" || layoutSlot === "key_indicator"
          ? "KPI"
          : t,
      layout: layoutSlot,
      sectionTitle: resolveSectionTitle(item, payload),
      payload: stampWidgetPayload(
        payload as DashboardWidgetDataResponse,
        item.key,
        String(item.label || payload.label || item.key)
      ),
    });
  }

  for (const [mapKey, payload] of Object.entries(widgetMap)) {
    const norm = mapKey.replace(/__\d+$/i, "").toLowerCase();
    if (consumed.has(norm) || !payload) continue;
    const t = normalizeWidgetType(payload.widget_type || "");
    if (!t || t === "LINK" || t === "HEADER") continue;
    const slot = inferLayoutSlot(mapKey, t, payload);
    if (slot === "health") continue;
    if (
      (slot === "business_kpi" || slot === "key_indicator") &&
      boardWidgetHasOverviewMetric(payload, mapKey)
    ) {
      ordered.push({
        key: mapKey,
        label: String(payload.label || mapKey),
        sortOrder: (payload.config?.sort_order as number) ?? 500,
        widgetType: t === "KPI" ? t : "KPI",
        layout: slot,
        sectionTitle: resolveSectionTitle(undefined, payload),
        payload:
          t === "KPI"
            ? applyKpiMetricsToPayload(payload)
            : payload,
      });
      consumed.add(norm);
      continue;
    }
    if (slot === "business_kpi" || slot === "key_indicator") continue;
    ordered.push({
      key: mapKey,
      label: String(payload.label || mapKey),
      sortOrder: (payload.config?.sort_order as number) ?? 500,
      widgetType: t,
      layout: inferLayoutSlot(mapKey, t, payload),
      sectionTitle: resolveSectionTitle(undefined, payload),
      payload,
    });
    consumed.add(norm);
  }

  supplementOverviewKpisFromBoard(ordered, widgetMap, consumed, catalog);

  const territoryFilterActive =
    Boolean(options?.selectedTerritory) &&
    options!.selectedTerritory !== ALL_TERRITORIES;
  const territorySales = territoryFilterActive
    ? readHomeTerritorySales(widgetMap)
    : null;

  const scopeChecked = ordered.map((entry) => {
    if (!territorySales || entry.widgetType !== "KPI") return entry;
    const kpi = entry.payload.kpis?.[0];
    const picked = pickWidgetKpiMetrics(
      {
        ...(entry.payload as unknown as Record<string, unknown>),
        label: entry.payload.label,
        config: entry.payload.config,
      },
      (kpi as unknown as Record<string, unknown>) || null,
      entry.key,
      entry.label
    );
    const v = picked?.value ?? kpi?.value;
    if (
      v == null ||
      !Number.isFinite(Number(v)) ||
      !homeKpiLikelyCompanyWideLeak(entry.key, Number(v), territorySales)
    ) {
      return entry;
    }
    return {
      ...entry,
      payload: blankHomeKpiForScopeMismatch(entry.payload),
    };
  });

  const sorted = dedupeOverviewKpiByLabel(
    scopeChecked.sort((a, b) => a.sortOrder - b.sortOrder)
  );
  const withoutLegacy = filterLegacyTerritoryCardKpis(
    sorted,
    /home_total_receivables|total_receivables|receivables_total/,
    /receivables_card/
  );
  const scoped = hideTerritoryBreakdownWhenFiltered(
    withoutLegacy,
    territoryFilterActive
  );
  return dedupeTerritoryKpiEntries(scoped);
}

/** When BA widget keys ≠ catalog, still fill Business Overview from batch KPIs. */
function supplementOverviewKpisFromBoard(
  ordered: HomeWidgetEntry[],
  widgetMap: Record<string, DashboardWidgetDataResponse | undefined>,
  consumed: Set<string>,
  catalog: HomeCatalogItem[]
): void {
  const overviewSlots = new Set<HomeLayoutSlot>(["business_kpi", "key_indicator"]);
  const overviewCount = ordered.filter(
    (e) => e.layout && overviewSlots.has(e.layout)
  ).length;
  if (overviewCount >= 2) return;

  const catalogLayout = new Map(
    catalog.map((c) => [normalizeCatalogKey(c.key), c.layout])
  );

  for (const [mapKey, payload] of Object.entries(widgetMap)) {
    if (!payload) continue;
    const norm = normalizeCatalogKey(mapKey);
    const eff = normalizeCatalogKey(effectiveWidgetKey(mapKey, payload));
    if (consumed.has(norm) || consumed.has(eff) || /health/.test(eff)) continue;

    let slot = resolveBoardOverviewSlot(mapKey, payload);
    if (!slot) {
      const fromCatalog = catalogLayout.get(eff) || catalogLayout.get(norm);
      if (fromCatalog === "business_kpi" || fromCatalog === "key_indicator") {
        slot = fromCatalog;
      }
    }
    if (!slot) continue;
    ordered.push({
      key: mapKey,
      label: String(payload.label || mapKey),
      sortOrder: (payload.config?.sort_order as number) ?? 500,
      widgetType: "KPI",
      layout: slot,
      payload: applyKpiMetricsToPayload(payload),
    });
    consumed.add(norm);
    consumed.add(eff);
  }
}

function effectiveWidgetKey(
  mapKey: string,
  payload?: DashboardWidgetDataResponse
): string {
  return String(payload?.widget_key || mapKey).trim();
}

/** Desk home board often uses sales_card / receivables_card (PIE/EXPANDABLE), not home_*_kpi keys. */
function isHomeOverviewBoardKey(mapKey: string, payload?: DashboardWidgetDataResponse): boolean {
  const k = effectiveWidgetKey(mapKey, payload)
    .replace(/__\d+$/i, "")
    .toLowerCase();
  if (/health|trend|insight|activ|ranking|matrix|_donut|sales_by_|sales_donut/.test(k)) {
    return false;
  }
  if (/^(sales_card|receivables_card|inventory_card|payables_card|purchases_card)(_|$)/.test(k)) {
    return true;
  }
  return /home_total_|total_sales|total_receivables|total_inventory|total_purchases|total_payables|gross_profit|gp_ytd|receivables_total|inventory_value|net_sales|sales_ytd|sales_mtd/.test(
    k
  );
}

function boardWidgetHasOverviewMetric(
  payload: DashboardWidgetDataResponse,
  mapKey?: string
): boolean {
  if (widgetPayloadHasNonZeroValue(payload)) return true;
  const summary = payload.chart?.summary?.value;
  if (
    summary != null &&
    Number.isFinite(Number(summary)) &&
    Number(summary) !== 0
  ) {
    return true;
  }
  if (mapKey && isHomeOverviewBoardKey(mapKey, payload)) {
    return (
      (payload.kpis?.length ?? 0) > 0 ||
      payload.chart != null ||
      (payload.rows?.length ?? 0) > 0 ||
      (payload.table?.rows?.length ?? 0) > 0
    );
  }
  return false;
}

function resolveBoardOverviewSlot(
  mapKey: string,
  payload: DashboardWidgetDataResponse
): HomeLayoutSlot | null {
  if (!boardWidgetHasOverviewMetric(payload, mapKey)) return null;
  const t = normalizeWidgetType(payload.widget_type || "");
  if (t === "KPI") {
    const slot = inferLayoutSlot(mapKey, t, payload);
    if (slot && slot !== "health") return slot;
  }
  if (!isHomeOverviewBoardKey(mapKey, payload)) return null;
  const k = effectiveWidgetKey(mapKey, payload).toLowerCase();
  if (/margin|ratio|cash|net_profit/.test(k)) return "key_indicator";
  return "business_kpi";
}

function inferLayoutSlot(
  key: string,
  widgetType: string,
  payload?: DashboardWidgetDataResponse
): HomeLayoutSlot | undefined {
  const k = effectiveWidgetKey(key, payload).toLowerCase();
  if (isHomeOverviewBoardKey(key, payload) && widgetType !== "LINE" && !/health/.test(k)) {
    if (/margin|ratio|cash|net_profit/.test(k)) return "key_indicator";
    return "business_kpi";
  }
  if (widgetType === "KPI") {
    if (/health/.test(k)) return "health";
    if (/margin|ratio|cash|net_profit/.test(k)) return "key_indicator";
    return "business_kpi";
  }
  if (widgetType === "LINE" || /trend/.test(k)) return "trend";
  if (/insight/.test(k)) return "quick_insight";
  if (/activ/.test(k)) return "recent_activity";
  if (widgetType === "LIST") {
    return /activ/.test(k) ? "recent_activity" : "quick_insight";
  }
  return undefined;
}

export type HomeLayout = {
  businessKpis: HomeWidgetEntry[];
  keyIndicators: HomeWidgetEntry[];
  healthGauges: HomeWidgetEntry[];
  trend?: HomeWidgetEntry;
  quickInsights?: HomeWidgetEntry;
  recentActivities?: HomeWidgetEntry;
  otherBlocks: HomeWidgetEntry[];
};

function promoteOverviewOtherBlocks(layout: HomeLayout): HomeLayout {
  if (layout.businessKpis.length >= 2) return layout;
  const promoted: HomeWidgetEntry[] = [];
  const rest: HomeWidgetEntry[] = [];
  for (const block of layout.otherBlocks) {
    const k = effectiveWidgetKey(block.key, block.payload).toLowerCase();
    const label = String(block.label || "").toLowerCase();
    const t = normalizeWidgetType(block.widgetType);
    const chartish =
      t === "EXPANDABLE" ||
      t === "PIE" ||
      t === "DONUT" ||
      t === "KPI" ||
      t === "TABLE";
    const overviewKey =
      isHomeOverviewBoardKey(block.key, block.payload) ||
      /_card(__\d+)?$/i.test(k);
    const overviewLabel =
      /total sales|net sales|receivables|inventory|payables|purchases|gross profit/.test(
        label
      ) && !/health|aging|overdue|dso|days/.test(label);
    if (
      chartish &&
      (overviewKey || overviewLabel) &&
      promoted.length < 8 &&
      !/health|trend|insight|activ|sales_by_|_donut|ranking|division|brand|salesperson/.test(
        k
      )
    ) {
      promoted.push({
        ...block,
        layout: "business_kpi",
        widgetType: "KPI",
      });
    } else {
      rest.push(block);
    }
  }
  if (!promoted.length) return layout;
  return {
    ...layout,
    businessKpis: [...layout.businessKpis, ...promoted].sort(
      (a, b) => a.sortOrder - b.sortOrder
    ),
    otherBlocks: rest,
  };
}

export function partitionHomeLayout(entries: HomeWidgetEntry[]): HomeLayout {
  const layout: HomeLayout = {
    businessKpis: [],
    keyIndicators: [],
    healthGauges: [],
    otherBlocks: [],
  };

  for (const entry of entries) {
    const slot =
      entry.layout ||
      inferLayoutSlot(entry.key, entry.widgetType, entry.payload);
    switch (slot) {
      case "business_kpi":
        layout.businessKpis.push(entry);
        break;
      case "key_indicator":
        layout.keyIndicators.push(entry);
        break;
      case "health":
        layout.healthGauges.push(entry);
        break;
      case "trend":
        layout.trend = layout.trend || entry;
        break;
      case "quick_insight":
        layout.quickInsights = layout.quickInsights || entry;
        break;
      case "recent_activity":
        layout.recentActivities = layout.recentActivities || entry;
        break;
      default:
        layout.otherBlocks.push(entry);
    }
  }

  return promoteOverviewOtherBlocks(layout);
}

export function buildHomeLayout(
  widgetDefs: MobileWidgetConfig[],
  widgetMap: Record<string, DashboardWidgetDataResponse | undefined>,
  options?: { selectedTerritory?: string }
): HomeLayout {
  return partitionHomeLayout(
    buildHomeWidgetEntries(widgetDefs, widgetMap, options)
  );
}
