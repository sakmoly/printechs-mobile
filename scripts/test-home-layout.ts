/**
 * Internal check: Home layout sections from a mock 41-widget board (Printechs-style keys).
 * Run: npx tsx scripts/test-home-layout.ts
 */
import { buildHomeLayout } from "../src/screens/home/buildHomeSections";
import type { DashboardWidgetDataResponse } from "../src/api/dashboardWidgetData";
import type { MobileWidgetConfig } from "../src/types/bootstrap";

function kpi(
  key: string,
  label: string,
  value: number,
  extra?: Partial<DashboardWidgetDataResponse>
): DashboardWidgetDataResponse {
  return {
    widget_key: key,
    widget_type: "KPI",
    label,
    kpis: [{ key: "v", label, value, format: "currency" }],
    meta: { source: "widget_data", currency: "SAR" },
    ...extra,
  };
}

function lineChart(key: string, label: string): DashboardWidgetDataResponse {
  return {
    widget_key: key,
    widget_type: "LINE",
    label,
    chart: {
      labels: ["Jan", "Feb", "Mar"],
      series: [{ label: "Sales", value: 100 }, { label: "Sales", value: 120 }],
    },
    meta: { source: "widget_data" },
  };
}

const widgetMap: Record<string, DashboardWidgetDataResponse> = {
  home_total_sales_kpi: kpi("home_total_sales_kpi", "Total Sales (SAR)", 1_700_000),
  home_total_receivables_kpi: kpi(
    "home_total_receivables_kpi",
    "Total Receivables (SAR)",
    786_200
  ),
  home_total_inventory_kpi: kpi(
    "home_total_inventory_kpi",
    "Total Inventory (SAR)",
    15_700_000
  ),
  home_sales_health: kpi("home_sales_health", "Sales Health", 28, {
    config: { render_hint: "health", format: "score" },
  }),
  home_receivables_health: kpi("home_receivables_health", "Receivables Health", 26, {
    config: { render_hint: "health", format: "score" },
  }),
  home_inventory_health: kpi("home_inventory_health", "Inventory Health", 15, {
    config: { render_hint: "health", format: "score" },
  }),
  home_trend_overview: lineChart("home_trend_overview", "Trend Overview"),
  sales_card__1: kpi("sales_card__1", "Net Sales", 1_700_000, {
    meta: { section_title: "Custom Section A" },
  }),
  receivables_total_kpi: kpi("receivables_total_kpi", "AR Total", 786_200, {
    meta: { section_title: "Custom Section B" },
  }),
};

const widgetDefsPrintechsStyle: MobileWidgetConfig[] = [
  { key: "sales_card", type: "PIE", label: "Total Sales", sort_order: 10 },
  { key: "receivables_card", type: "EXPANDABLE", label: "Receivables", sort_order: 20 },
  { key: "home_sales_health", type: "KPI", label: "Sales Health", sort_order: 109 },
  { key: "home_trend_overview", type: "LINE", label: "Trend", sort_order: 150 },
];

const widgetDefs: MobileWidgetConfig[] = [
  { key: "home_total_sales_kpi", type: "KPI", label: "Total Sales", sort_order: 10 },
  { key: "home_sales_health", type: "KPI", label: "Sales Health", sort_order: 109 },
  { key: "home_trend_overview", type: "LINE", label: "Trend", sort_order: 150 },
  { key: "sales_card__1", type: "KPI", label: "Sales Card", sort_order: 11 },
];

const widgetMapPrintechs: Record<string, DashboardWidgetDataResponse> = {
  sales_card: {
    widget_key: "sales_card",
    widget_type: "PIE",
    label: "Total Sales (SAR)",
    chart: {
      labels: ["Dammam"],
      series: [{ label: "Dammam", value: 1_700_000 }],
      summary: { value: 1_700_000, value_ly: 1_500_000, change_pct: 13.3 },
    },
    meta: { source: "widget_data", currency: "SAR" },
  },
  receivables_card: kpi("receivables_card", "Total Receivables (SAR)", 786_200),
  home_sales_health: widgetMap.home_sales_health,
  home_receivables_health: widgetMap.home_receivables_health,
  home_inventory_health: widgetMap.home_inventory_health,
  home_trend_overview: widgetMap.home_trend_overview,
};

const layoutAll = buildHomeLayout(widgetDefs, widgetMap, {
  selectedTerritory: "__all__",
});
const layoutDammam = buildHomeLayout(widgetDefs, widgetMap, {
  selectedTerritory: "Dammam",
});

function report(name: string, layout: ReturnType<typeof buildHomeLayout>) {
  const sections = new Map<string, number>();
  for (const b of layout.businessKpis) {
    const t = b.sectionTitle?.trim() || "Business Overview";
    sections.set(t, (sections.get(t) || 0) + 1);
  }
  console.log(`\n=== ${name} ===`);
  console.log("businessKpis:", layout.businessKpis.length, "sections:", [...sections.entries()]);
  console.log("keyIndicators:", layout.keyIndicators.length);
  console.log("healthGauges:", layout.healthGauges.length);
  console.log("trend:", layout.trend?.key ?? "—");
  console.log("otherBlocks:", layout.otherBlocks.length);
}

report("All territories", layoutAll);
report("Dammam filter", layoutDammam);

const layoutPrintechs = buildHomeLayout(widgetDefsPrintechsStyle, widgetMapPrintechs, {
  selectedTerritory: "Dammam",
});
report("Printechs sales_card (PIE) only", layoutPrintechs);

const ok =
  layoutAll.businessKpis.length >= 3 &&
  layoutAll.healthGauges.length >= 3 &&
  layoutAll.trend != null &&
  layoutPrintechs.businessKpis.length >= 2;
const multiSection = layoutAll.businessKpis.some((b) => b.sectionTitle);
const singleGridOk = layoutAll.businessKpis.length >= 3 && layoutPrintechs.businessKpis.length >= 2;
console.log(
  singleGridOk
    ? "\nPASS mock layout (use single Business Overview grid in UI)"
    : "\nFAIL mock layout"
);
console.log(
  multiSection
    ? "Note: BA section_title on KPIs — UI must not split into stacked rows."
    : ""
);
process.exit(singleGridOk ? 0 : 1);
