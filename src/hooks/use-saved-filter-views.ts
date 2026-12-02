import { useCallback, useEffect, useState } from "react";

export interface SavedFilterView<T> {
  id: string;
  name: string;
  filters: T;
}

function readViews<T>(key: string): SavedFilterView<T>[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((view): view is SavedFilterView<T> =>
      Boolean(view && typeof view.id === "string" && typeof view.name === "string" && view.filters && typeof view.filters === "object"),
    );
  } catch {
    return [];
  }
}

export function useSavedFilterViews<T>(storageKey: string) {
  const [views, setViews] = useState<SavedFilterView<T>[]>(() => readViews<T>(storageKey));

  useEffect(() => setViews(readViews<T>(storageKey)), [storageKey]);

  const saveView = useCallback((name: string, filters: T) => {
    const next = [...views, { id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`, name, filters }];
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setViews(next);
      return true;
    } catch {
      return false;
    }
  }, [storageKey, views]);

  const deleteView = useCallback((id: string) => {
    const next = views.filter(view => view.id !== id);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setViews(next);
      return true;
    } catch {
      return false;
    }
  }, [storageKey, views]);

  return { views, saveView, deleteView };
}
