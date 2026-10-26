import React from "react";
import type { SalesWidgetEntry } from "../../screens/sales/buildSalesSections";
import type { SalesByDrillScope } from "../../utils/salesByDivisionDrill";
import { SalesTrendChart } from "./SalesTrendChart";
import { SalesByTabs } from "./SalesByTabs";
import { ManagementAttentionStrip } from "./ManagementAttentionStrip";
type Props = {
  entry: SalesWidgetEntry;
  showLy?: boolean;
  salesByScope?: SalesByDrillScope;
};

export function SalesWidgetBlock({ entry, showLy = true, salesByScope }: Props) {
  const { widgetType, layout } = entry;

  switch (widgetType) {
    case "LINE":
      return <SalesTrendChart entry={entry} />;
    case "DONUT":
    case "PIE":
      if (layout === "summary_donut") return null;
      return (
        <SalesByTabs
          entries={[entry]}
          scope={salesByScope}
          showLy={showLy}
        />
      );
    case "RANKING":
    case "TABLE":
      return (
        <SalesByTabs
          entries={[entry]}
          scope={salesByScope}
          showLy={showLy}
        />
      );
    case "LIST":
      return <ManagementAttentionStrip entry={entry} />;
    case "KPI":
      // Overview KPIs render in SalesKpiRowGrid (2-column) at top of screen.
      return null;
    default:
      return null;
  }
}

