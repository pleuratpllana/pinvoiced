import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { FileText, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { DialogTitle } from "@/components/ui/dialog";
import { calculate, formatMoney } from "@/lib/invoice/model";
import { clientMatchesSearch, invoiceMatchesSearch } from "@/lib/invoice/search";
import { useStudio } from "@/lib/invoice/store";
import { InvoiceStatusSelect } from "./invoice-status-select";

export function GlobalRecordSearch() {
  const { data } = useStudio();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const invoices = useMemo(() => query.trim() ? data.invoices.filter(invoice => invoiceMatchesSearch(invoice, query)) : [], [data.invoices, query]);
  const clients = useMemo(() => query.trim() ? data.clients.filter(client => clientMatchesSearch(client, query)) : [], [data.clients, query]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const target = event.target;
      const isEditingText = target instanceof Element && Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" || isEditingText) return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const onOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) setQuery("");
  };

  return <>
    <Button type="button" variant="outline" className="global-search-trigger" onClick={() => setOpen(true)} aria-label="Search invoices and clients">
      <Search size={14} /><span>Search</span><kbd><span>Ctrl/⌘</span><span>K</span></kbd>
    </Button>
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <DialogTitle className="sr-only">Search invoices and clients</DialogTitle>
      <Command className="global-search-command" shouldFilter={false}>
        <CommandInput placeholder="Search invoices and clients…" value={query} onValueChange={setQuery} aria-label="Search invoices and clients" />
        <CommandList>
          <CommandEmpty>{query.trim() ? "No matching invoices or clients." : "Type an invoice number, client, email, or service."}</CommandEmpty>
          {invoices.length > 0 && <CommandGroup heading={`Invoices · ${invoices.length}`}>
            {invoices.map(invoice => <div className="global-search-invoice-row" key={`invoice-${invoice.id}`}>
              <CommandItem value={`invoice-${invoice.id}`} onSelect={() => { onOpenChange(false); void navigate({ to: "/invoices/$invoiceId/edit", params: { invoiceId: invoice.id } }); }}>
                <FileText aria-hidden="true" />
                <span className="global-search-result-main"><strong>{invoice.number}</strong><small>{invoice.client?.company || invoice.client?.name || invoice.name}</small></span>
                <span className="global-search-result-meta"><strong>{formatMoney(calculate(invoice).total, invoice.currency)}</strong></span>
              </CommandItem>
              <InvoiceStatusSelect invoice={invoice} />
            </div>)}
          </CommandGroup>}
          {clients.length > 0 && <CommandGroup heading={`Clients · ${clients.length}`}>
            {clients.map(client => <CommandItem key={`client-${client.id}`} value={`client-${client.id}`} onSelect={() => { onOpenChange(false); void navigate({ to: "/clients/$clientId/edit", params: { clientId: client.id } }); }}>
              <Users aria-hidden="true" />
              <span className="global-search-result-main"><strong>{client.company || client.name || "Unnamed client"}</strong><small>{[client.name !== (client.company || client.name) ? client.name : "", client.email].filter(Boolean).join(" · ") || client.country}</small></span>
            </CommandItem>)}
          </CommandGroup>}
        </CommandList>
        <div className="global-search-hint"><span>Up/down to navigate</span><span>Enter to open</span><kbd>Esc</kbd></div>
      </Command>
    </CommandDialog>
  </>;
}
