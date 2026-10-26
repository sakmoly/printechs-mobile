import { useQuery } from "@tanstack/react-query";
import {
  buildCustomer360DrillSeed,
  fetchCustomer360,
  mergeCustomer360Partial,
  searchCustomers,
} from "../api/customer360";
import type { Customer360 } from "../api/customer360Types";
import { appQueryClient } from "../api/queryClient";
import type { AnalysisRow } from "../api/genericAnalysisTypes";

export type Customer360QueryParams = {
  from_date?: string;
  to_date?: string;
  company?: string;
  trust_party?: boolean;
};

export function customer360QueryKey(
  customer: string | undefined,
  params?: Customer360QueryParams
) {
  return [
    "customer-360",
    customer,
    params?.from_date,
    params?.to_date,
    params?.trust_party ? "1" : "0",
  ] as const;
}

/** Drill seed may sit on an old cache key (e.g. company in key) — copy to canonical key. */
export function promoteCustomer360DrillSeed(
  customer: string,
  params: Customer360QueryParams
): void {
  const canonical = customer360QueryKey(customer, params);
  if (appQueryClient.getQueryData<Customer360>(canonical)) return;
  const matches = appQueryClient.getQueriesData<Customer360>({
    queryKey: ["customer-360", customer],
  });
  for (const [, cached] of matches) {
    if (cached?.meta?.profile_source === "receivables_drill_seed") {
      appQueryClient.setQueryData(canonical, cached);
      return;
    }
  }
}

/** Show list-row AR immediately while get_customer_360 + enrich run. */
export function seedCustomer360FromReceivablesRow(
  row: AnalysisRow,
  params: Customer360QueryParams & { customer: string }
): void {
  const key = customer360QueryKey(params.customer, params);
  appQueryClient.setQueryData<Customer360>(
    key,
    buildCustomer360DrillSeed(row, params.company)
  );
}

export function useCustomerSearch(
  query: string,
  territory: string | undefined,
  enabled = true
) {
  const territoryKey =
    territory && territory !== "__all__" ? territory : "";
  return useQuery({
    queryKey: ["customer-search", query, territoryKey],
    queryFn: () => searchCustomers(query, { territory }),
    enabled: enabled && query.trim().length >= 0,
    staleTime: 30_000,
    retry: 1,
  });
}

export function useCustomer360(
  customer: string | undefined,
  params?: Customer360QueryParams,
  options?: { enabled?: boolean; refetchOnMount?: boolean | "always" }
) {
  return useQuery({
    queryKey: customer360QueryKey(customer, params),
    queryFn: () => {
      if (customer) {
        promoteCustomer360DrillSeed(customer, params || {});
      }
      const key = customer360QueryKey(customer, params);
      if (__DEV__) {
        console.log("[customer-360] fetch", { customer, ...params });
      }
      return fetchCustomer360({
        customer: customer!,
        company: params?.company,
        from_date: params?.from_date,
        to_date: params?.to_date,
        trust_party: params?.trust_party,
        onPartial: (partial) => {
          appQueryClient.setQueryData<Customer360>(key, (prev) =>
            mergeCustomer360Partial(prev, partial)
          );
        },
      });
    },
    enabled: Boolean(customer) && options?.enabled !== false,
    staleTime: 120_000,
    gcTime: 10 * 60_000,
    retry: 1,
    refetchOnMount: options?.refetchOnMount ?? true,
    placeholderData: (previousData, previousQuery) => {
      const prevCustomer = previousQuery?.queryKey?.[1];
      if (prevCustomer === customer) return previousData;
      return undefined;
    },
  });
}
