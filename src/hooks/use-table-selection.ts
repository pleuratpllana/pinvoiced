import { useState } from "react";

export function useTableSelection() {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleRow = (id: string, selected: boolean) => {
    setSelectedIds(current => selected
      ? current.includes(id) ? current : [...current, id]
      : current.filter(selectedId => selectedId !== id));
  };

  const togglePage = (ids: string[], selected: boolean) => {
    setSelectedIds(current => selected
      ? [...new Set([...current, ...ids])]
      : current.filter(id => !ids.includes(id)));
  };

  const add = (ids: string[]) => setSelectedIds(current => [...new Set([...current, ...ids])]);
  const remove = (ids: string[]) => setSelectedIds(current => current.filter(id => !ids.includes(id)));
  const clear = () => setSelectedIds([]);

  const pageState = (ids: string[]) => {
    const someSelected = ids.some(id => selectedIds.includes(id));
    const allSelected = ids.length > 0 && ids.every(id => selectedIds.includes(id));
    return { allSelected, someSelected };
  };

  return { selectedIds, toggleRow, togglePage, add, remove, clear, pageState };
}
