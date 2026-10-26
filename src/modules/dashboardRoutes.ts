/**
 * Drill routes live under the More tab stack (`/more/...`) so navigation works
 * on Expo Router 58 and the bottom tab bar stays visible.
 */

import { router } from "expo-router";

const BOARD_ALIASES: Record<string, string> = {
  receivables: "receivables_overview",
  sales: "sales_overview",
  inventory: "inventory_overview",
  collection: "collection_overview",
  executive: "executive_overview",
  payables: "payables_overview",
  vat: "vat_overview",
};

/** More-tab stack prefix (group `(tabs)` is omitted from URLs). */
const MORE = "/more";

export function normalizeDashboardBoardKey(raw: string): string {
  const key = String(raw || "").trim();
  if (!key) return "";
  const lower = key.toLowerCase();
  return BOARD_ALIASES[lower] || key;
}

export function pushDashboardBoard(boardKey: string): void {
  const key = normalizeDashboardBoardKey(boardKey);
  if (!key) return;
  const href = `${MORE}/dashboard-board/${encodeURIComponent(key)}`;
  if (__DEV__) {
    console.log("[nav] dashboard-board", key, "→", href);
  }
  router.push(href as never);
}

export function pushBoardTabs(moduleKey: string): void {
  const key = String(moduleKey || "").trim();
  if (!key) return;
  const href = `${MORE}/board-tabs/${encodeURIComponent(key)}`;
  if (__DEV__) {
    console.log("[nav] board-tabs", key, "→", href);
  }
  router.push(href as never);
}

export function dashboardBoardPath(boardKey: string): string {
  const key = normalizeDashboardBoardKey(boardKey);
  return `${MORE}/dashboard-board/${encodeURIComponent(key)}`;
}

export function boardTabsPath(moduleKey: string): string {
  return `${MORE}/board-tabs/${encodeURIComponent(String(moduleKey || "").trim())}`;
}

function isHomeRoute(route: string): boolean {
  const r = String(route || "").trim();
  return (
    r === "/(tabs)" ||
    r === "/(tabs)/" ||
    r === "/" ||
    r === "/index" ||
    r === MORE ||
    r === `${MORE}/`
  );
}

/** Normalize legacy `/dashboard-board/…` and flat paths into `/more/…`. */
export function toMoreDrillHref(route: string): string {
  const r = String(route || "").trim();
  if (!r || isHomeRoute(r)) return "/(tabs)";
  if (r.startsWith("/(auth)/")) return r;
  if (r.startsWith(`${MORE}/`) || r === MORE) return r;

  if (r.startsWith("/(tabs)/more/")) {
    return r.replace("/(tabs)/more", MORE);
  }
  // Other tab destinations (settings, employees, …) — do not rewrite.
  if (r.startsWith("/(tabs)/")) {
    return r;
  }

  const legacyBoard = r.match(/^\/dashboard-board\/(.+)$/i);
  if (legacyBoard?.[1]) {
    return `${MORE}/dashboard-board/${legacyBoard[1]}`;
  }
  const legacyTabs = r.match(/^\/board-tabs\/(.+)$/i);
  if (legacyTabs?.[1]) {
    return `${MORE}/board-tabs/${legacyTabs[1]}`;
  }
  const legacyReport = r.match(/^\/report-list\/(.+)$/i);
  if (legacyReport?.[1]) {
    return `${MORE}/report-list/${legacyReport[1]}`;
  }

  if (r.startsWith("/")) {
    return `${MORE}${r}`;
  }
  return `${MORE}/${r}`;
}

export function navigateTabsDrill(route: string): void {
  const href = toMoreDrillHref(route);
  if (href === "/(tabs)") {
    router.replace("/(tabs)" as never);
    return;
  }
  if (__DEV__) {
    console.log("[nav] drill", href);
  }
  router.push(href as never);
}

/** Hub tile keys that must open a board, not Home. */
export function isHubBoardModuleKey(key: string): boolean {
  const k = String(key || "").toLowerCase();
  if (BOARD_ALIASES[k]) return true;
  if (/_overview$/.test(k)) return true;
  if (/^receivables?$|^inventory$|^collection$|^payables?$|^vat/.test(k)) {
    return true;
  }
  if (/^sales(_|$)/.test(k) && k !== "sales_widget") return true;
  return false;
}

export function boardKeyForHubItem(key: string): string {
  return normalizeDashboardBoardKey(key);
}

/** Parse hub route or legacy `/dashboard-board/…` into a board id. */
export function boardKeyFromHubRoute(route: string): string | null {
  const r = String(route || "").trim();
  const m = r.match(/dashboard-board\/([^/?#]+)/i);
  if (!m?.[1]) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

export function moduleKeyFromBoardTabsRoute(route: string): string | null {
  const r = String(route || "").trim();
  const m = r.match(/board-tabs\/([^/?#]+)/i);
  if (!m?.[1]) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

export function openHubDashboardRoute(route: string): void {
  const tabsKey = moduleKeyFromBoardTabsRoute(route);
  if (tabsKey) {
    pushBoardTabs(tabsKey);
    return;
  }
  const boardKey = boardKeyFromHubRoute(route);
  if (boardKey) {
    pushDashboardBoard(boardKey);
    return;
  }
  if (route.startsWith("/") && !isHomeRoute(route)) {
    navigateTabsDrill(route);
  }
}
