import { useEffect, useReducer, useState } from "react";
import { errorMessage, type CustomerApi } from "./api.js";

export const maxQuantity = 2_147_483_647;
const wholeRupees = new Intl.NumberFormat("en-IN");
const localDateTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

export function money(paise: number | string | bigint) {
  const amount = BigInt(paise);
  return `₹${wholeRupees.format(amount / 100n)}.${String(amount % 100n).padStart(2, "0")}`;
}

export function when(timestamp: string) {
  return localDateTime.format(new Date(timestamp));
}

export function useClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function useCustomerQuery<T>(api: CustomerApi, path: string) {
  const [revision, refresh] = useReducer((value: number) => value + 1, 0);
  const [result, setResult] = useState<{
    path: string;
    data?: T;
    error?: string;
    revision: number;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ path, data, revision });
      },
      (error: unknown) => {
        if (!controller.signal.aborted)
          setResult((previous) => ({
            ...(previous?.path === path && previous.data !== undefined
              ? { data: previous.data }
              : {}),
            path,
            error: errorMessage(error),
            revision,
          }));
      },
    );
    return () => controller.abort();
  }, [api, path, revision]);

  const current = result?.path === path ? result : undefined;
  return {
    data: current?.data,
    error: current?.revision === revision ? current.error : undefined,
    loading: current?.revision !== revision,
    refresh,
  };
}
