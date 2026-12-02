import { useState, type FormEvent, type ReactNode } from "react";
import { BookmarkPlus, Filter, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import type { SavedFilterView } from "@/hooks/use-saved-filter-views";

export function RecordSearchInput({ value, onChange, placeholder, label }: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <label className="record-search-input">
      <Search size={15} aria-hidden="true" />
      <input type="search" value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} aria-label={label} />
      {value && <button type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => onChange("")}><X size={14} /></button>}
    </label>
  );
}

export function RecordFilterPopover({ activeCount, title, onClear, children }: { activeCount: number; title: string; onClear: () => void; children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" className="record-filter-trigger" aria-label={activeCount ? `Filters, ${activeCount} active` : "Filters"}>
          <Filter size={14} /> Filters {activeCount > 0 && <span className="record-filter-count">{activeCount}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="record-filter-popover">
        <div className="record-filter-heading"><div><strong>{title}</strong><span>Refine the records shown</span></div>{activeCount > 0 && <Button type="button" variant="ghost" size="sm" onClick={onClear}>Clear all</Button>}</div>
        <div className="record-filter-options">{children}</div>
      </PopoverContent>
    </Popover>
  );
}

export function ActiveFilterChips({ filters, onClear }: { filters: Array<{ key: string; label: string }>; onClear: (key: string) => void }) {
  if (!filters.length) return null;
  return <div className="active-filter-chips" aria-label="Active filters"><span className="active-filter-label">Active filters</span>{filters.map(filter => <span className="active-filter-chip" key={filter.key}>{filter.label}<button type="button" aria-label={`Remove filter ${filter.label}`} onClick={() => onClear(filter.key)}><X size={12} /></button></span>)}</div>;
}

export function NoRecordResults({ onClear }: { onClear: () => void }) {
  return <div className="record-no-results"><strong>No matching records</strong><span>Try adjusting the search or filters.</span><Button type="button" variant="outline" size="sm" onClick={onClear}>Clear search and filters</Button></div>;
}

export function SavedFilterViews<T>({
  views,
  filters,
  onApply,
  onSave,
  onDelete,
  label,
}: {
  views: SavedFilterView<T>[];
  filters: T;
  onApply: (filters: T) => void;
  onSave: (name: string, filters: T) => boolean;
  onDelete: (id: string) => boolean;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const serializedFilters = JSON.stringify(filters);
  const selectedView = views.find(view => JSON.stringify(view.filters) === serializedFilters);

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;
    if (!onSave(trimmedName, filters)) {
      toast.error("This view could not be saved in browser storage.");
      return;
    }
    toast.success("Filter view saved");
    setName("");
    setOpen(false);
  };

  return <>
    <div className="saved-filter-views">
      <Select disabled={views.length === 0} value={selectedView?.id ?? ""} onValueChange={id => {
        const view = views.find(item => item.id === id);
        if (view) onApply(view.filters);
      }}>
        <SelectTrigger aria-label={`Saved ${label.toLowerCase()} views`} className="saved-filter-select"><SelectValue placeholder={views.length ? "Saved views" : "No saved views"} /></SelectTrigger>
        <SelectContent>{views.map(view => <SelectItem key={view.id} value={view.id}>{view.name}</SelectItem>)}</SelectContent>
      </Select>
      {selectedView && <Button type="button" variant="ghost" size="icon" aria-label={`Delete saved view ${selectedView.name}`} onClick={() => {
        if (onDelete(selectedView.id)) toast.success("Filter view deleted");
        else toast.error("This view could not be removed from browser storage.");
      }}><Trash2 size={14} /></Button>}
      <Button type="button" variant="outline" className="saved-filter-save" onClick={() => setOpen(true)}><BookmarkPlus size={14} />Save view</Button>
    </div>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <form onSubmit={save}>
          <DialogHeader><DialogTitle>Save {label.toLowerCase()} filters</DialogTitle><DialogDescription>Save these filters to reuse them later. Your search text stays unchanged.</DialogDescription></DialogHeader>
          <label className="saved-filter-name"><span>View name</span><input autoFocus maxLength={48} required value={name} onChange={event => setName(event.target.value)} placeholder="For example, Overdue invoices" /></label>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Save view</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}
