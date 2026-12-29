import type { Reply, Request } from "../api/productAssistant";

export function selectProduct(result: Reply, item_code: string): Request {
  return { item_code, section: result.section, price: result.price, target: result.target };
}

export function pageRequest(input: Request, result: Reply): Request {
  return {
    ...selectProduct(result, result.item?.item_code ?? ""),
    item_code: result.item?.item_code,
    customer: input.customer, query: result.query || input.query, offset: result.next_offset,
  };
}

/** A page of suggestions must never silently switch the product. */
export function automaticSelection(input: Request, result: Reply): Request | undefined {
  const rows = result.items;
  if (input.offset || !rows?.[0]?.exact_match || rows[1]?.exact_match) return;
  return selectProduct(result, rows[0].item_code);
}

export function amount(raw: string, mode: "target" | "price") {
  const value = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(value)) return;
  const n = Number(value);
  if (!Number.isFinite(n) || (mode === "target" ? n >= 100 : n <= 0 || n > 1e12)) return;
  return n;
}
