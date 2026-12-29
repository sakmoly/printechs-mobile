import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Keyboard, Platform, Pressable, ScrollView, type ScrollViewInstance,
  StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Speech from "expo-speech";
import { SafeScreen } from "../src/components/SafeScreen";
import { ProductCapture } from "../src/components/ProductCapture";
import { ProductAnswer, Chip } from "../src/components/ProductAnswer";
import { useProductAccess, enquire, Item, Request, Reply, Section } from "../src/api/productAssistant";
import { HOME } from "../src/screens/home/homeTheme";
import { useAuthStore } from "../src/store/auth";
import { automaticSelection, amount } from "../src/utils/productEnquiry";

type Turn = { label: string; input: Request; result: Reply };

export default function ProductAssistant() {
  const { data, isPending } = useProductAccess();
  const identity = useAuthStore(s => [s.serverConfig.serverUrl, s.user?.username, s.user?.email, s.isAuthenticated].join("|"));
  if (!data?.actions?.includes("search_items")) return (
    <SafeScreen showStackHome><View style={s.panel}>
      <Text>{isPending ? "Checking product access…" : "Product enquiry is unavailable for this profile."}</Text>
      <Chip label="Back" press={() => router.back()} />
    </View></SafeScreen>
  );
  return <Conversation key={identity + data.company} {...data} />;
}

function Conversation({ ai, company, actions }: { ai: boolean; company: string; actions: string[] }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [selected, select] = useState<Item>();
  const [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState(false);
  const [chat, setChat] = useState(false);
  const [calc, setCalc] = useState<"price" | "target">();
  const scroll = useRef<ScrollViewInstance>(null);
  const waiting = useRef(false);
  useEffect(() => () => { void Speech.stop(); }, []);
  const locked = busy || voice;
  async function ask(label: string, input: Request) {
    if (waiting.current || voice) return;
    waiting.current = true;
    setBusy(true);
    Keyboard.dismiss();
    setCalc(undefined);
    void Speech.stop();
    try {
      let result = await enquire(input);
      const direct = automaticSelection(input, result);
      if (direct) result = await enquire(direct);
      if (!result.item && !result.items && !result.prompt) throw Error();
      if (input.query && result.items) result = { ...result, ...input };
      if (result.item || result.items) select(result.item);
      setTurns(prev => [...prev.slice(-19), { label, input, result }]);
      setDraft("");
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response?.status;
      const prompt = status === 403 ? "Your profile does not allow this enquiry." :
        input.section === "margin" ? "Check your amount and the latest receipt valuation." :
        "No verified answer available. Retry or search by product code.";
      setTurns(prev => [...prev.slice(-19), { label, input, result: { prompt } }]);
    } finally {
      setBusy(false);
      waiting.current = false;
    }
  }
  const submit = () => {
    const value = draft.trim();
    if (!value || locked) return;
    if (calc) {
      const n = amount(value, calc);
      if (n === undefined) return;
      void ask(calc === "target" ? value + "% margin" : "Sell at " + value,
        { item_code: selected?.item_code, section: "margin", [calc]: n });
    } else void ask(value, chat && ai ? { question: value, item_code: selected?.item_code } : { query: value });
  };
  const action = (label: string, section: Section) => <Chip label={label}
    press={() => void ask(label, { section, item_code: selected?.item_code })} />;
  const reset = () => {
    void Speech.stop();
    setTurns([]); select(undefined); setDraft(""); setCalc(undefined); setChat(false);
  };
  return (
    <SafeScreen showStackHome={false} style={{ backgroundColor: HOME.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={s.header}>
          <Pressable accessibilityLabel="Back" hitSlop={12} onPress={() => router.back()}>
            <Ionicons name="arrow-back" color={HOME.title} size={24} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>Product assistant</Text>
            <Text numberOfLines={1} style={s.hint}>{company} · Current session</Text>
          </View>
          <Pressable disabled={locked} hitSlop={10} onPress={reset}><Text style={s.link}>Clear</Text></Pressable>
        </View>
        <ScrollView ref={scroll} contentContainerStyle={s.panel} keyboardShouldPersistTaps="handled">
          {!turns.length && <View style={s.intro}>
            <Ionicons name="cube-outline" size={36} color={HOME.link} />
            <Text style={s.title}>Find a product</Text>
            <Text style={s.hint}>Enter a name or item code, or scan its barcode. Select a result to explore stock and transactions.</Text>
            {ai && <Text style={s.hint}>Switch to Ask AI for questions like “Who last bought this item?”</Text>}
          </View>}
          {turns.map((turn, i) => <View key={i} style={{ gap: 10 }}
            onLayout={event => {
              if (i === turns.length - 1) scroll.current?.scrollTo({ y: event.nativeEvent.layout.y - 12 });
            }}>
            <Text style={s.bubble}>{turn.label}</Text>
            <ProductAnswer {...turn} ask={ask} />
          </View>)}
          {busy && <ActivityIndicator color={HOME.link} />}
        </ScrollView>
        <View style={s.footer}>
          {selected && <View style={s.row}>
            <Text numberOfLines={1} style={{ flex: 1, fontWeight: "700", color: HOME.title }}>{selected.item_code} · {selected.item_name}</Text>
            <Pressable disabled={locked} onPress={() => { select(undefined); setCalc(undefined); setDraft(""); setChat(false); }}>
              <Text style={s.link}>New item</Text>
            </Pressable>
          </View>}
          {!!selected && !locked && <ScrollView horizontal showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>
            {action("Stock", "stock")}
            {actions.includes("get_sales_history") && action("Sales", "sales")}
            {actions.includes("get_price_list") && action("Prices", "prices")}
            {actions.includes("get_cost_details") && <>
              {action("Landed cost", "cost")}
              <Chip label="Sell at…" press={() => { setCalc("price"); setDraft(""); }} />
              <Chip label="Target margin" press={() => { setCalc("target"); setDraft(""); }} />
            </>}
          </ScrollView>}
          {ai && !calc && <View style={s.row}>
            <Pressable disabled={locked} onPress={() => setChat(!chat)}><Text style={s.link}>{chat ? "Use search" : "Ask AI"}</Text></Pressable>
            <Text style={[s.hint, { flex: 1 }]}>{chat ? "Question text goes to OpenAI." : "Direct ERP search"}</Text>
          </View>}
          {calc && <Pressable onPress={() => { setCalc(undefined); setDraft(""); }}>
            <Text style={s.link}>Cancel calculation</Text>
            {draft !== "" && amount(draft, calc) === undefined &&
              <Text style={{ color: HOME.red }}>{calc === "target" ? "Use a percentage from 0 to below 100." : "Enter a positive net unit price."}</Text>}
          </Pressable>}
          <View style={s.row}>
            <ProductCapture ai={ai} disabled={locked} onBusy={setVoice}
              scan={v => void ask(v, { query: v })} draft={v => { setCalc(undefined); setDraft(v); setChat(true); }} />
            <TextInput style={s.input} value={draft} onChangeText={setDraft} editable={!locked}
              onSubmitEditing={submit} maxLength={chat ? 500 : 140} returnKeyType="send" autoCorrect={false}
              keyboardType={calc ? "decimal-pad" : "default"}
              placeholderTextColor={HOME.subtitle}
              placeholder={voice ? "Voice input…" : calc === "target" ? "Margin 0–99.99%" : calc ? "Net price / unit" :
                chat ? "Ask about a product" : "Name or code"} />
            <Pressable disabled={locked || !draft.trim()} accessibilityLabel="Send" onPress={submit}>
              <Ionicons name="arrow-up-circle" size={40} color={draft.trim() ? HOME.link : HOME.subtitle} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeScreen>
  );
}

const s = StyleSheet.create({
  panel: { padding: 16, gap: 16 },
  header: { flexDirection: "row", backgroundColor: "white", alignItems: "center", padding: 16, gap: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  footer: { backgroundColor: "white", padding: 12, gap: 10, borderTopWidth: 1, borderColor: HOME.border },
  intro: { gap: 12, padding: 18, backgroundColor: "white", borderRadius: 18 },
  title: { fontSize: 19, fontWeight: "700", color: HOME.title },
  hint: { color: HOME.subtitle, lineHeight: 20, fontSize: 14 },
  link: { color: HOME.link, fontWeight: "600", paddingVertical: 5 },
  bubble: { backgroundColor: HOME.title, color: "white", padding: 13, borderRadius: 18, alignSelf: "flex-end", maxWidth: "90%" },
  input: { flex: 1, backgroundColor: HOME.bg, color: HOME.value, borderRadius: 18, paddingHorizontal: 12, height: 46 },
});
