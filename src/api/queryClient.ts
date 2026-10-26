import { QueryClient } from "@tanstack/react-query";

/** Shared React Query client (root layout + drill prefetch). */
export const appQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: true,
      staleTime: 60_000,
      gcTime: 10 * 60_000,
    },
  },
});
