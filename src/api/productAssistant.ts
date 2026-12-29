import { useQuery } from "@tanstack/react-query";
import { http } from "./http";
import { oauthApi } from "./oauth";
import { resolveCompanyName, unwrapFrappeMessage } from "./apiResilience";
import { useAuthStore } from "../store/auth";

export type Item = { item_code: string; item_name: string; brand?: string; stock_uom: string; exact_match?: number };
export type Section = "stock" | "overview" | "sales" | "cost" | "prices" | "margin";
export type Request = {
  query?: string; offset?: number; question?: string; item_code?: string;
  customer?: string; section?: Section; price?: number; target?: number;
};
type Transaction = {
  document: string; posting_date: string; qty: number; uom: string; currency: string;
  net_rate: number; unit_net: number; customer?: string; customer_name?: string;
  supplier_name?: string; receipt_valuation?: number; voucher_cost_per_unit?: number;
};
export type Reply = Request & {
  prompt?: string; items?: Item[]; item?: Item; next_offset?: number;
  as_of?: string; currency?: string; company?: string;
  stock?: { warehouse: string; actual_qty: number; reserved_qty: number; unreserved_qty: number; valuation_rate?: number }[];
  sales?: Transaction[]; receipts?: Transaction[];
  prices?: { price_list: string; price_list_rate: number; currency: string; uom: string }[];
  estimate?: { cost: number; price: number; profit: number; margin_percent: number };
};
type Capabilities = { ai: boolean; actions: string[]; company: string };

function session(s: ReturnType<typeof useAuthStore.getState>) {
  return JSON.stringify([s.serverConfig.serverUrl, s.user?.username, s.user?.email,
    s.permissions.scope?.company, s.user?.company, s.isAuthenticated]);
}

async function call<T>(method: string, body: object): Promise<T> {
  const state = useAuthStore.getState();
  const server = state.serverConfig.serverUrl?.trim();
  if (!state.isAuthenticated || !server || !(await oauthApi.getValidToken())) throw Error("Session unavailable");
  const sameSession = () => session(state) === session(useAuthStore.getState());
  if (!sameSession()) throw Error("Session changed");
  http.setBaseUrl(server);
  const result = await http.post<unknown>("/api/method/erp_analysis." + method, {
    company: resolveCompanyName(state.permissions.scope?.company, state.user?.company), ...body,
  }, { silentError: true, timeout: 35000 });
  if (!sameSession()) throw Error("Session changed");
  return unwrapFrappeMessage(result) as T;
}

export function useProductAccess() {
  const key = useAuthStore(session);
  const enabled = useAuthStore(s => !!s.serverConfig.serverUrl?.trim() && s.isAuthenticated);
  return useQuery({
    queryKey: ["product-access", key], enabled, retry: false, staleTime: 60000,
    queryFn: () => call<Capabilities>("product.capabilities", {}),
  });
}

export const transcribe = (audio: string) => call<{ text: string }>("ai_assistant.transcribe", { audio });

export function enquire(input: Request) {
  const method = input.question ? "ai_assistant.chat" :
    input.query ? "product.search_items" : "product.get_product_360";
  return call<Reply>(method, input);
}
