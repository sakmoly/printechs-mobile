import React from "react";
import { Text, Pressable, View, StyleSheet } from "react-native";
import * as Speech from "expo-speech";
import { HOME } from "../screens/home/homeTheme";
import type { Reply, Request } from "../api/productAssistant";
import { selectProduct, pageRequest } from "../utils/productEnquiry";

export function Chip({ label, press }: { label: string; press: () => void }) {
  return <Pressable accessibilityRole="button" onPress={press} style={styles.chip}>
    <Text style={{ color: HOME.link, fontWeight: "600" }}>{label}</Text>
  </Pressable>;
}

const number = (n?: number) => n == null ? "—" : Number(n).toLocaleString("en", { maximumFractionDigits: 4 });
type Props = { result: Reply; input: Request; ask: (label: string, input: Request) => void };

export function ProductAnswer({ result: r, input, ask }: Props) {
  const { item, stock, sales, receipts, prices, estimate } = r;
  const code = item?.item_code;
  const money = (n?: number) => n == null ? "Unavailable" : r.currency + " " + number(n);
  const title = item ? item.item_name + " · " + item.item_code : "";
  const summary = [title];
  if (stock?.length) summary.push(number(stock.reduce((n, w) => n + Number(w.actual_qty), 0)) + " " + item?.stock_uom + " on hand");
  if (sales?.length && !input.offset) summary.push("Last sold to " + sales[0].customer_name + " at " + sales[0].currency + " " + number(sales[0].net_rate) + " per " + sales[0].uom);
  if (receipts?.length && !input.offset) summary.push("Last receipt valuation " + money(receipts[0].receipt_valuation) + " per " + item?.stock_uom);
  if (estimate) summary.push("At " + money(estimate.price) + " the gross margin is " + estimate.margin_percent + "%");

  return <View style={styles.card}>
    {r.prompt && <Text style={styles.title}>{r.prompt}</Text>}
    {r.items && <>
      <Text style={styles.title}>{r.items.length ? "Select a product" : "No matching products"}</Text>
      {r.items.map(i => <Pressable key={i.item_code} style={styles.line}
        onPress={() => ask(i.item_code, selectProduct(r, i.item_code))}>
        <Text style={styles.link}>{i.item_name}</Text>
        <Text style={styles.muted}>{[i.item_code, i.brand, i.stock_uom].filter(Boolean).join(" · ")}</Text>
      </Pressable>)}
    </>}
    {item && <>
      <Text style={styles.muted}>{r.company} · {String(r.as_of).slice(0, 16)}</Text>
      <Text selectable style={styles.title}>{title}</Text>
      {summary.slice(1).map(t => <Text key={t} style={styles.key}>{t}</Text>)}
      {stock && <>
        <Text style={styles.heading}>Stock by warehouse · {item.stock_uom}</Text>
        {!stock.length && <Text>No stock records in your warehouse scope.</Text>}
        {stock.map(w => <View style={styles.line} key={w.warehouse}>
          <Text style={styles.key}>{w.warehouse}</Text>
          <Text>{number(w.actual_qty)} on hand · {number(w.reserved_qty)} reserved</Text>
          <Text>{number(w.unreserved_qty)} after sales reservations</Text>
          {w.valuation_rate != null && <Text style={styles.muted}>Valuation per unit · {money(w.valuation_rate)}</Text>}
        </View>)}
      </>}
      {[sales, receipts].map((rows, index) => rows && <View key={index}>
        <Text style={styles.heading}>{index ? "Purchase receipts" : "Sales invoices"}</Text>
        {!rows.length && <Text>No matching transactions in your scope.</Text>}
        {rows.map((row, i) => <View style={styles.line} key={i}>
          <Text style={styles.key}>{row.customer_name || row.supplier_name}</Text>
          <Text selectable style={styles.muted}>{row.posting_date} · {row.document}</Text>
          <Text>{number(row.qty)} {row.uom} at {row.currency} {number(row.net_rate)} net</Text>
          <Text>Net per {item.stock_uom} · {money(row.unit_net)}</Text>
          {!!index && <>
            <Text>Receipt valuation · {money(row.receipt_valuation)} / {item.stock_uom}</Text>
            <Text style={styles.muted}>Landed cost voucher allocation · {money(row.voucher_cost_per_unit)} / {item.stock_uom}</Text>
          </>}
          {row.customer && !input.customer && <Pressable style={{ paddingVertical: 8 }}
            onPress={() => ask("Sales to " + row.customer_name, { section: "sales", item_code: code, customer: row.customer })}>
            <Text style={styles.link}>Customer price history →</Text>
          </Pressable>}
        </View>)}
      </View>)}
      {prices && <>
        <Text style={styles.heading}>General selling prices</Text>
        {!prices.length && <Text>No current prices.</Text>}
        {prices.map((p, i) => <Text key={i}>{p.price_list} · {p.currency} {number(p.price_list_rate)} / {p.uom || item.stock_uom}</Text>)}
      </>}
      {estimate && <Text>Estimated gross profit {money(estimate.profit)} per {item.stock_uom} at last receipt valuation {money(estimate.cost)}. Excludes tax and overhead.</Text>}
      <View style={{ alignSelf: "flex-start" }}>
        <Chip label="Read summary" press={() => { void Speech.stop().then(() => Speech.speak(summary.join(". "))); }} />
      </View>
    </>}
    {r.next_offset != null && <Chip label="Show more" press={() => ask("More results", pageRequest(input, r))} />}
  </View>;
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 7, borderRadius: 16, backgroundColor: "white", borderWidth: 1, borderColor: HOME.border },
  line: { borderTopColor: HOME.border, borderTopWidth: 1, paddingVertical: 10, gap: 4 },
  title: { fontSize: 18, color: HOME.title, fontWeight: "700" },
  muted: { color: HOME.subtitle, fontSize: 13 },
  heading: { color: HOME.teal, fontSize: 14, fontWeight: "700", marginTop: 8, marginBottom: 5 },
  key: { fontWeight: "600", color: HOME.value, fontSize: 15 },
  link: { color: HOME.link, fontWeight: "600", fontSize: 15 },
  chip: { paddingHorizontal: 13, paddingVertical: 11, backgroundColor: "#eaf1ff", borderRadius: 20, alignItems: "center" },
});
