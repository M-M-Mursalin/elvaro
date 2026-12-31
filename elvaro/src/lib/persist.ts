"use client";
import { useSyncExternalStore } from "react";

/** localStorage-backed list shared across components and tabs; empty during SSR. */
export function persisted<T>(key: string) {
  const empty: T[] = [];
  let value: T[] | null = null;
  const subs = new Set<() => void>();
  const read = (): T[] => {
    if (value === null) { try { const v = JSON.parse(localStorage.getItem(key) ?? "[]"); value = Array.isArray(v) ? v : empty; } catch { value = empty; } }
    return value!;
  };
  const set = (next: T[] | ((v: T[]) => T[])) => {
    value = typeof next === "function" ? next(read()) : next;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
    subs.forEach((f) => f());
  };
  const subscribe = (f: () => void) => {
    subs.add(f);
    const onStorage = (e: StorageEvent) => { if (e.key === key) { value = null; f(); } };
    window.addEventListener("storage", onStorage);
    return () => { subs.delete(f); window.removeEventListener("storage", onStorage); };
  };
  return { set, get: read, use: () => useSyncExternalStore(subscribe, read, () => empty) };
}
