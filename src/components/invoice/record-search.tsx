import type { ReactNode } from "react";
import { Filter, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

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
