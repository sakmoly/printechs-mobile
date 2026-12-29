import React from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { HOME } from "../screens/home/homeTheme";
import { useProductAccess } from "../api/productAssistant";

export function ProductEntry() {
  const { data } = useProductAccess();
  if (!data?.actions?.includes("search_items")) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push("/product-assistant")}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: HOME.title,
        padding: 16, borderRadius: 16, marginBottom: 14 }}>
      <Ionicons name="search" size={23} color="#fff" />
      <View style={{ flex: 1 }}>
        <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>Product assistant</Text>
        <Text style={{ color: "#dbeafe", marginTop: 3 }}>
          {data.ai ? "Type, scan or ask by voice" : "Search by name, item code or barcode"}
        </Text>
      </View>
      <Ionicons name="chevron-forward" color="#fff" size={20} />
    </Pressable>
  );
}
