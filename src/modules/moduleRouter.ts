/**
 * Option A — navigate from a resolved More-hub item by screen_type.
 */

import { Alert } from "react-native";
import type { ResolvedHubItem } from "./resolveHubItems";
import { navigateToModule } from "./navigateToModule";
import {
  boardKeyForHubItem,
  boardKeyFromHubRoute,
  isHubBoardModuleKey,
  moduleKeyFromBoardTabsRoute,
  navigateTabsDrill,
  openHubDashboardRoute,
  pushDashboardBoard,
} from "./dashboardRoutes";

export function openHubItem(item: ResolvedHubItem): void {
  if (item.updateRequired || !item.route) {
    Alert.alert(
      "Update required",
      `${item.title} is enabled for this site but needs a newer app version.`
    );
    return;
  }

  const type = String(item.screenType || "module").toLowerCase();
  const route = String(item.route || "").trim();

  if (type === "report_list") {
    navigateTabsDrill(route);
    return;
  }

  const hasBoardRoute =
    Boolean(boardKeyFromHubRoute(route)) ||
    Boolean(moduleKeyFromBoardTabsRoute(route));

  if (type === "dashboard" || hasBoardRoute || isHubBoardModuleKey(item.key)) {
    if (hasBoardRoute) {
      openHubDashboardRoute(route);
    } else {
      pushDashboardBoard(boardKeyForHubItem(item.key));
    }
    return;
  }

  // Built-in module screens (Customer 360, etc.)
  if (route.startsWith("/")) {
    navigateTabsDrill(route);
    return;
  }

  navigateToModule(item.key);
}
