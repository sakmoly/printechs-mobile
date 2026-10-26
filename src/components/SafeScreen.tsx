import React from "react";
import {
  Platform,
  StatusBar,
  StyleProp,
  StyleSheet,
  TouchableOpacity,
  ViewStyle,
} from "react-native";
import {
  SafeAreaView,
  type Edge,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useSegments } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { goAppHome } from "./ScreenHeaderNav";

type Props = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /**
   * Pad below the status bar. Set false when the screen header already calls
   * systemStatusBarClearance (HomeAppBar, gradient headers, etc.).
   */
  includeTop?: boolean;
  /** Extra pt below status bar when includeTop is true */
  topExtra?: number;
  edges?: Edge[];
  bottomExtra?: number;
  /** Tab navigator — tab bar clears system nav; no extra bottom pad on root */
  aboveTabBar?: boolean;
  /**
   * Floating home on stack drill screens (no tab bar).
   * `auto` = show when route is outside `(tabs)`.
   */
  showStackHome?: boolean | "auto";
};

function useOutsideTabNavigator(): boolean {
  const segments = useSegments();
  const first = String(segments[0] ?? "");
  return first !== "(tabs)" && first !== "(auth)";
}

function StackHomeFab() {
  const insets = useSafeAreaInsets();
  return (
    <TouchableOpacity
      style={[
        stackHomeFabStyles.fab,
        { bottom: systemHomeClearance(insets.bottom, 64) },
      ]}
      onPress={goAppHome}
      activeOpacity={0.88}
      accessibilityLabel="Home dashboard"
      accessibilityRole="button"
    >
      <Ionicons name="home" size={22} color="#ffffff" />
    </TouchableOpacity>
  );
}

const stackHomeFabStyles = StyleSheet.create({
  fab: {
    position: "absolute",
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#667eea",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0f172a",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
    zIndex: 40,
  },
});

/**
 * Minimum bottom clearance so the system Home button / 3-button nav
 * is never covered — Android often reports insets.bottom = 0 incorrectly.
 */
export function systemHomeClearance(insetBottom: number, extra = 8): number {
  const minNav =
    Platform.OS === "android" ? 48 : Platform.OS === "ios" ? 8 : 0;
  return Math.max(insetBottom, minNav) + extra;
}

/**
 * Top clearance for headers — Android edge-to-edge often reports insets.top = 0.
 */
export function systemStatusBarClearance(insetTop: number, extra = 0): number {
  const minTop =
    Platform.OS === "android"
      ? StatusBar.currentHeight ?? 28
      : 0;
  return Math.max(insetTop, minTop) + extra;
}

/** Shared insets for tab screens, scroll views, and modals */
export function useSafeScreenInsets(opts?: { aboveTabBar?: boolean }) {
  const insets = useSafeAreaInsets();
  const aboveTabBar = opts?.aboveTabBar !== false;

  const topInset = systemStatusBarClearance(
    insets.top,
    Platform.OS === "ios" ? 8 : 6
  );
  const bottomInset = aboveTabBar
    ? 12
    : systemHomeClearance(insets.bottom, 12);
  const scrollPaddingBottom = aboveTabBar
    ? 28
    : systemHomeClearance(insets.bottom, 28);
  const modalSheetPaddingBottom = systemHomeClearance(insets.bottom, 16);

  return {
    insets,
    topInset,
    bottomInset,
    scrollPaddingBottom,
    modalSheetPaddingBottom,
  };
}

/**
 * Screen root that clears the system navigation / home indicator.
 * Use on root stack screens (no tab bar). Prefer `aboveTabBar` inside `(tabs)`.
 */
export function SafeScreen({
  children,
  style,
  includeTop = false,
  topExtra,
  edges,
  bottomExtra = 8,
  aboveTabBar,
  showStackHome = "auto",
}: Props) {
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const firstSegment = String(segments[0] ?? "");
  const outsideTabs =
    firstSegment !== "(tabs)" && firstSegment !== "(auth)";
  const resolvedAboveTabBar =
    aboveTabBar ?? firstSegment === "(tabs)";
  const showFab =
    showStackHome === true || (showStackHome === "auto" && outsideTabs);
  const resolvedEdges: Edge[] =
    edges ?? (resolvedAboveTabBar ? [] : ["bottom"]);
  const padBottom =
    !resolvedAboveTabBar && resolvedEdges.includes("bottom")
      ? systemHomeClearance(insets.bottom, bottomExtra)
      : undefined;
  const padTop = includeTop
    ? systemStatusBarClearance(
        insets.top,
        topExtra ?? (Platform.OS === "ios" ? 8 : 6)
      )
    : undefined;

  return (
    <SafeAreaView
      style={[{ flex: 1, paddingBottom: padBottom, paddingTop: padTop }, style]}
      edges={resolvedEdges.filter((e) => e !== "bottom" && e !== "top")}
    >
      {children}
      {showFab ? <StackHomeFab /> : null}
    </SafeAreaView>
  );
}
