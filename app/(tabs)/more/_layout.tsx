import { Stack } from "expo-router";

/**
 * More tab stack — hub + drill screens. Keeps the bottom tab bar visible (SDK 58
 * flat hidden tabs often jump to Home instead of the target route).
 */
export default function MoreStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "slide_from_right",
      }}
    />
  );
}
