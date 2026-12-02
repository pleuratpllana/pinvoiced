import { useEffect, useMemo, useState, type KeyboardEvent, type SetStateAction } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, CloudUpload, Copy, Download, FileText, Image as ImageIcon, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { InvoiceDocument } from "./document";
import { NewInvoiceFlow } from "./new-invoice-flow";
import { ConfirmDeleteDialog } from "./confirm-delete-dialog";
import { RecordActionsMenu } from "./record-actions-menu";
import { deleteRecordAction } from "./delete-record-action";
import { BulkDeleteToolbar, SelectAllMatchingRecords, TableSelectionCheckbox } from "./table-selection";
import { InvoiceStatusSelect } from "./invoice-status-select";
import { ChoiceField, Field, NumberField } from "./fields";
import { useStudio } from "@/lib/invoice/store";
import { prepareLogoImage } from "@/lib/invoice/logo-image";
import {
  calculate,
  displayDate,
  formatMoney,
  INVOICE_STATUS_OPTIONS,
  initialData,
  invoiceStatus,
  previewInvoice,
  quarterlyTaxEstimate,
  validBackup,
  type Client,
  type Business,
  type Invoice,
  type PaymentMethod,
  type Template,
} from "@/lib/invoice/model";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTablePagination } from "@/hooks/use-table-pagination";
import { useTableSelection } from "@/hooks/use-table-selection";
import { useTableDeletion } from "@/hooks/use-table-deletion";
import { useSavedFilterViews } from "@/hooks/use-saved-filter-views";
import { useFileDrop } from "@/hooks/use-file-drop";
import { CreateInvoiceButton } from "./create-invoice-button";
import { TablePagination } from "./table-pagination";
import { ActiveFilterChips, NoRecordResults, RecordFilterPopover, RecordSearchInput, SavedFilterViews } from "./record-search";
import { filterClients, filterInvoices, invoiceEuroTotal, type ClientSearchFilters, type InvoiceSearchFilters } from "@/lib/invoice/search";

const settingsSections = [
  { id: "settings-business", label: "Business" },
  { id: "settings-tax", label: "Tax profile" },
  { id: "settings-payment", label: "Invoice defaults" },
  { id: "settings-portability", label: "Data portability" },
] as const;

const initialInvoiceFilters = (): InvoiceSearchFilters => ({ query: "", statuses: [], clientId: "", dateField: "issueDate", dateFrom: "", dateTo: "", amountMin: "", amountMax: "" });
const initialClientFilters = (): ClientSearchFilters => ({ query: "", type: "", country: "" });
type InvoiceSortField = "name" | "client" | "issueDate" | "status" | "amount";
type InvoiceSortState = { field: InvoiceSortField; direction: "asc" | "desc" };

export function InvoicesPage() {
  const { data, newInvoice, newInvoiceFromIssued, duplicateInvoice, deleteInvoices, user } = useStudio();
  const navigate = useNavigate();
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const selection = useTableSelection();
  const selectedIds = selection.selectedIds;
  const deletion = useTableDeletion({
    singular: "Invoice",
    plural: "invoices",
    deleteRecords: deleteInvoices,
    onDeleted: selection.remove,
    description: "This permanently removes the selected invoice records from your workspace.",
    errorMessage: () => "Selected invoices could not be deleted. Check available storage.",
  });
  const [filters, setFilters] = useState<InvoiceSearchFilters>(initialInvoiceFilters);
  const invoiceSavedViews = useSavedFilterViews<Omit<InvoiceSearchFilters, "query">>(`invoicely:saved-filter-views:${user?.id ?? "local"}:invoices`);
  const [invoiceSort, setInvoiceSort] = useState<InvoiceSortState | null>(null);
  const visibleInvoices = useMemo(() => filterInvoices(data.invoices, filters), [data.invoices, filters]);
  const sortedInvoices = useMemo(() => {
    if (!invoiceSort) return visibleInvoices;
    const direction = invoiceSort.direction === "asc" ? 1 : -1;
    return [...visibleInvoices].sort((left, right) => {
      if (invoiceSort.field === "amount") {
        const leftAmount = invoiceEuroTotal(left);
        const rightAmount = invoiceEuroTotal(right);
        if (leftAmount === null) return rightAmount === null ? 0 : 1;
        if (rightAmount === null) return -1;
        return (leftAmount - rightAmount) * direction;
      }
      const leftValue = invoiceSort.field === "name" ? left.name || left.number
        : invoiceSort.field === "client" ? left.client?.company || left.client?.name || ""
          : invoiceSort.field === "issueDate" ? left.issueDate
            : invoiceStatus(left);
      const rightValue = invoiceSort.field === "name" ? right.name || right.number
        : invoiceSort.field === "client" ? right.client?.company || right.client?.name || ""
          : invoiceSort.field === "issueDate" ? right.issueDate
            : invoiceStatus(right);
      return leftValue.localeCompare(rightValue, undefined, { numeric: true, sensitivity: "base" }) * direction;
    });
  }, [visibleInvoices, invoiceSort]);
  const invoicePagination = useTablePagination(sortedInvoices);
  const updateInvoiceFilters = (next: SetStateAction<InvoiceSearchFilters>) => {
    setFilters(next);
    invoicePagination.resetPage();
  };
  const updateInvoiceSort = (next: SetStateAction<InvoiceSortState | null>) => {
    setInvoiceSort(next);
    invoicePagination.resetPage();
  };
  const toggleInvoiceSort = (field: InvoiceSortField) => updateInvoiceSort(current => ({ field, direction: current?.field === field && current.direction === "asc" ? "desc" : "asc" }));
  const invoiceSortHeader = (field: InvoiceSortField, label: string) => {
    const active = invoiceSort?.field === field;
    return <button type="button" className="invoice-sort-button" onClick={() => toggleInvoiceSort(field)} aria-label={`Sort by ${label}${active ? `, ${invoiceSort.direction === "asc" ? "ascending" : "descending"}` : ""}`}><span>{label}</span>{active && <span className="invoice-sort-direction" aria-hidden="true">{invoiceSort.direction === "asc" ? "ASC" : "DESC"}</span>}</button>;
  };
  const visibleInvoiceIds = visibleInvoices.map(invoice => invoice.id);
  const currentPageInvoiceIds = invoicePagination.pageItems.map(invoice => invoice.id);
  const invoicePageSelection = selection.pageState(currentPageInvoiceIds);
  const selectedMatchingCount = visibleInvoiceIds.filter(id => selectedIds.includes(id)).length;
  const selectedOutsideFilterCount = selectedIds.filter(id => !visibleInvoiceIds.includes(id)).length;
  const invoiceFilterChips = [
    ...(filters.statuses.length ? [{ key: "statuses", label: `Status: ${filters.statuses.join(", ")}` }] : []),
    ...(filters.clientId ? [{ key: "clientId", label: `Client: ${data.clients.find(client => client.id === filters.clientId)?.company || data.clients.find(client => client.id === filters.clientId)?.name || "Selected client"}` }] : []),
    ...(filters.dateFrom || filters.dateTo ? [{ key: "date", label: `${filters.dateField === "issueDate" ? "Issue" : "Due"}: ${filters.dateFrom || "…"} – ${filters.dateTo || "…"}` }] : []),
    ...(filters.amountMin || filters.amountMax ? [{ key: "amount", label: `Amount: €${filters.amountMin || "0"} – €${filters.amountMax || "∞"}` }] : []),
  ];
  const clearInvoiceFilters = () => updateInvoiceFilters(initialInvoiceFilters());
  const clearInvoiceFilter = (key: string) => updateInvoiceFilters(current => {
    if (key === "statuses") return { ...current, statuses: [] };
    if (key === "clientId") return { ...current, clientId: "" };
    if (key === "date") return { ...current, dateFrom: "", dateTo: "" };
    if (key === "amount") return { ...current, amountMin: "", amountMax: "" };
    return current;
  });
  const activeInvoiceFilterCount = filters.statuses.length + Number(Boolean(filters.clientId)) + Number(Boolean(filters.dateFrom || filters.dateTo)) + Number(Boolean(filters.amountMin || filters.amountMax));
  const create = (method: PaymentMethod, source?: Invoice) => {
    const invoice = source ? newInvoiceFromIssued(source.id, method) : newInvoice(undefined, method);
    if (!invoice) { toast.error("A new invoice could not be created. Check available storage."); return; }
    setPaymentDialogOpen(false);
    void navigate({ to: "/studio", search: { invoice: invoice.id } });
  };
  const duplicate = (id: string) => {
    const copy = duplicateInvoice(id);
    if (!copy) { toast.error("Invoice could not be duplicated. Check available storage."); return; }
    toast.success(`Draft ${copy.number} created`);
    void navigate({ to: "/studio", search: { invoice: copy.id } });
  };
  return (
    <main className="page-content">
      <header className="page-title-row">
        <div>
          <div className="eyebrow">YOUR STUDIO / RECORDS</div>
          <h1>
            Invoices<span className="heading-period">.</span>
          </h1>
          <p className="page-subtitle">Every draft and issued invoice, together.</p>
        </div>
        <BulkDeleteToolbar selectedCount={selectedIds.length} onDelete={() => deletion.requestDelete(selectedIds, `${selectedIds.length} selected invoice${selectedIds.length === 1 ? "" : "s"}`)}>
          {selectedOutsideFilterCount > 0 && <span role="status">{selectedOutsideFilterCount} selected outside current filters</span>}
        </BulkDeleteToolbar>
        <CreateInvoiceButton onClick={() => setPaymentDialogOpen(true)} />
      </header>
      {data.invoices.length ? (
        <>
          <div className="record-toolbar">
            <RecordSearchInput value={filters.query} onChange={query => updateInvoiceFilters(current => ({ ...current, query }))} placeholder="Search invoice, client, or service…" label="Search invoices" />
            <div className="record-toolbar-controls">
              <div className="invoice-mobile-sort">
                <label htmlFor="invoice-mobile-sort">Sort</label>
                <Select value={invoiceSort?.field ?? "default"} onValueChange={value => updateInvoiceSort(current => value === "default" ? null : { field: value as InvoiceSortField, direction: current?.field === value ? current.direction : "asc" })}>
                  <SelectTrigger id="invoice-mobile-sort" aria-label="Sort invoices by"><SelectValue /></SelectTrigger><SelectContent>
                    <SelectItem value="default">Default order</SelectItem><SelectItem value="name">Invoice name</SelectItem><SelectItem value="issueDate">Date</SelectItem><SelectItem value="client">Client</SelectItem><SelectItem value="status">Status</SelectItem><SelectItem value="amount">Amount</SelectItem>
                  </SelectContent>
                </Select>
                {invoiceSort && <Button type="button" variant="outline" size="icon" className="invoice-sort-direction-button" aria-label={`Sort ${invoiceSort.direction === "asc" ? "descending" : "ascending"}`} onClick={() => updateInvoiceSort(current => current ? { ...current, direction: current.direction === "asc" ? "desc" : "asc" } : current)}>{invoiceSort.direction === "asc" ? "Asc" : "Desc"}</Button>}
              </div>
              <RecordFilterPopover activeCount={activeInvoiceFilterCount} title="Invoice filters" onClear={clearInvoiceFilters}>
                <section className="record-filter-section"><strong>Status</strong><div className="record-filter-status-list">{INVOICE_STATUS_OPTIONS.map(status => <label className="record-filter-check" key={status}><input type="checkbox" checked={filters.statuses.includes(status)} onChange={event => updateInvoiceFilters(current => ({ ...current, statuses: event.target.checked ? [...current.statuses, status] : current.statuses.filter(item => item !== status) }))} />{status}</label>)}</div></section>
                <section className="record-filter-section"><strong>Client</strong><Select value={filters.clientId || "__all_clients__"} onValueChange={value => updateInvoiceFilters(current => ({ ...current, clientId: value === "__all_clients__" ? "" : value }))}><SelectTrigger aria-label="Filter invoices by client"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="__all_clients__">All clients</SelectItem>{data.clients.map(client => <SelectItem key={client.id} value={client.id}>{client.company || client.name || client.email || "Unnamed client"}</SelectItem>)}</SelectContent></Select></section>
                <section className="record-filter-section"><strong>Date range</strong><Select value={filters.dateField} onValueChange={value => updateInvoiceFilters(current => ({ ...current, dateField: value as InvoiceSearchFilters["dateField"] }))}><SelectTrigger aria-label="Invoice date to filter"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="issueDate">Issue date</SelectItem><SelectItem value="dueDate">Due date</SelectItem></SelectContent></Select><div className="record-filter-range"><label className="record-filter-field"><span>From</span><input type="date" aria-label="Invoice date from" value={filters.dateFrom} onChange={event => updateInvoiceFilters(current => ({ ...current, dateFrom: event.target.value }))} /></label><label className="record-filter-field"><span>To</span><input type="date" aria-label="Invoice date to" value={filters.dateTo} onChange={event => updateInvoiceFilters(current => ({ ...current, dateTo: event.target.value }))} /></label></div></section>
                <section className="record-filter-section"><strong>Amount (EUR equivalent)</strong><div className="record-filter-range"><label className="record-filter-field"><span>Minimum</span><input type="number" min="0" step="0.01" aria-label="Minimum invoice amount in EUR" placeholder="0.00" value={filters.amountMin} onChange={event => updateInvoiceFilters(current => ({ ...current, amountMin: event.target.value }))} /></label><label className="record-filter-field"><span>Maximum</span><input type="number" min="0" step="0.01" aria-label="Maximum invoice amount in EUR" placeholder="Any" value={filters.amountMax} onChange={event => updateInvoiceFilters(current => ({ ...current, amountMax: event.target.value }))} /></label></div></section>
              </RecordFilterPopover>
              <SavedFilterViews
                label="invoice"
                views={invoiceSavedViews.views}
                filters={{ statuses: filters.statuses, clientId: filters.clientId, dateField: filters.dateField, dateFrom: filters.dateFrom, dateTo: filters.dateTo, amountMin: filters.amountMin, amountMax: filters.amountMax }}
                onApply={saved => updateInvoiceFilters(current => ({ ...current, ...saved }))}
                onSave={invoiceSavedViews.saveView}
                onDelete={invoiceSavedViews.deleteView}
              />
            </div>
            <ActiveFilterChips filters={invoiceFilterChips} onClear={clearInvoiceFilter} />
          </div>
          <SelectAllMatchingRecords selectedCount={selectedMatchingCount} totalCount={visibleInvoiceIds.length} pageSize={invoicePagination.pageSize} recordLabel="invoice" onSelectAll={() => selection.add(visibleInvoiceIds)} />
          {visibleInvoices.length ? <div className="table-scroll ds-card">
          <table className="data-table invoices-data-table">
            <thead>
              <tr>
                <th><TableSelectionCheckbox label="Select all invoices on this page" checked={invoicePageSelection.allSelected ? true : invoicePageSelection.someSelected ? "indeterminate" : false} onChange={checked => selection.togglePage(currentPageInvoiceIds, checked)} /></th>
                <th aria-sort={invoiceSort?.field === "name" ? invoiceSort.direction === "asc" ? "ascending" : "descending" : "none"}>{invoiceSortHeader("name", "INVOICE / NAME")}</th>
                <th aria-sort={invoiceSort?.field === "issueDate" ? invoiceSort.direction === "asc" ? "ascending" : "descending" : "none"}>{invoiceSortHeader("issueDate", "DATE")}</th>
                <th aria-sort={invoiceSort?.field === "client" ? invoiceSort.direction === "asc" ? "ascending" : "descending" : "none"}>{invoiceSortHeader("client", "CLIENT")}</th>
                <th aria-sort={invoiceSort?.field === "status" ? invoiceSort.direction === "asc" ? "ascending" : "descending" : "none"}>{invoiceSortHeader("status", "STATUS")}</th>
                <th className="amount-cell" aria-sort={invoiceSort?.field === "amount" ? invoiceSort.direction === "asc" ? "ascending" : "descending" : "none"}>{invoiceSortHeader("amount", "AMOUNT")}</th>
                <th><span className="sr-only">ACTIONS</span></th>
              </tr>
            </thead>
            <tbody>
              {invoicePagination.pageItems.map((i) => (
                <tr key={i.id} className="invoice-record-row" onClick={(event) => {
                  if ((event.target as HTMLElement).closest("a, button, input, [role=checkbox]")) return;
                  void navigate({ to: "/invoices/$invoiceId/edit", params: { invoiceId: i.id } });
                }}>
                  <td><TableSelectionCheckbox label={`Select invoice ${i.number}`} checked={selectedIds.includes(i.id)} onChange={checked => selection.toggleRow(i.id, checked)} /></td>
                  <td data-label="Invoice">
                    <Link
                      className="invoice-table-link"
                      to="/invoices/$invoiceId/edit"
                      params={{ invoiceId: i.id }}
                      aria-label={`Open invoice ${i.number} for editing`}
                    >
                      <strong>{i.number}</strong>
                      <span className="secondary">{i.name}</span>
                    </Link>
                  </td>
                  <td data-label="Date" title={i.issueDate || undefined}>{i.issueDate ? displayDate(i.issueDate) : "—"}</td>
                  <td data-label="Client"><span className="client-table-identity">{i.client?.logo && <img src={i.client.logo} alt="" />}{i.client?.company || i.client?.name || "—"}</span></td>
                  <td data-label="Status"><InvoiceStatusSelect invoice={i} /></td>
                  <td className="amount-cell" data-label="Amount">{formatMoney(calculate(i).total, i.currency)}</td>
                  <td data-label="Actions"><div className="row-actions"><RecordActionsMenu label={`invoice ${i.number}`} actions={[
                    { label: "Edit", icon: <Pencil size={15} />, onSelect: () => { void navigate({ to: "/invoices/$invoiceId/edit", params: { invoiceId: i.id } }); } },
                    { label: "Duplicate", icon: <Copy size={15} />, onSelect: () => duplicate(i.id) },
                    deleteRecordAction(() => deletion.requestDelete([i.id], `${i.number} · ${i.name}`)),
                  ]} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
          <TablePagination
            label="Invoice table"
            totalItems={invoicePagination.totalItems}
            pageIndex={invoicePagination.pageIndex}
            pageSize={invoicePagination.pageSize}
            pageCount={invoicePagination.pageCount}
            startItem={invoicePagination.startItem}
            endItem={invoicePagination.endItem}
            onPageChange={invoicePagination.setPage}
            onPageSizeChange={invoicePagination.setPageSize}
          />
          </div> : <NoRecordResults onClear={() => { clearInvoiceFilters(); selection.clear(); }} />}
        </>
      ) : (
        <Empty title="No invoices yet." />
      )}
      <NewInvoiceFlow open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen} data={data} onCreate={create} />
      {deletion.dialog}
    </main>
  );
}
export function ClientsPage() {
  const { data, deleteClients, user } = useStudio();
  const navigate = useNavigate();
  const selection = useTableSelection();
  const selectedIds = selection.selectedIds;
  const deletion = useTableDeletion({
    singular: "Client",
    plural: "clients",
    deleteRecords: deleteClients,
    onDeleted: selection.remove,
    description: "This permanently removes the selected client profiles. Existing invoices keep their recipient snapshots.",
    errorMessage: count => `${count > 1 ? "Selected clients" : "Client"} could not be deleted. Check available storage.`,
  });
  const [filters, setFilters] = useState<ClientSearchFilters>(initialClientFilters);
  const clientSavedViews = useSavedFilterViews<Omit<ClientSearchFilters, "query">>(`invoicely:saved-filter-views:${user?.id ?? "local"}:clients`);
  const visibleClients = useMemo(() => filterClients(data.clients, filters), [data.clients, filters]);
  const clientPagination = useTablePagination(visibleClients);
  const updateClientFilters = (next: SetStateAction<ClientSearchFilters>) => {
    setFilters(next);
    clientPagination.resetPage();
  };
  const countries = useMemo(() => [...new Set(data.clients.map(client => client.country.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [data.clients]);
  const clientFilterChips = [
    ...(filters.type ? [{ key: "type", label: `Type: ${filters.type}` }] : []),
    ...(filters.country ? [{ key: "country", label: `Country: ${filters.country}` }] : []),
  ];
  const activeClientFilterCount = Number(Boolean(filters.type)) + Number(Boolean(filters.country));
  const visibleClientIds = visibleClients.map(client => client.id);
  const currentPageClientIds = clientPagination.pageItems.map(client => client.id);
  const clientPageSelection = selection.pageState(currentPageClientIds);
  const selectedMatchingCount = visibleClientIds.filter(id => selectedIds.includes(id)).length;
  const clearClientFilters = () => updateClientFilters(initialClientFilters());
  const clearClientFilter = (key: string) => updateClientFilters(current => key === "type" ? { ...current, type: "" } : key === "country" ? { ...current, country: "" } : current);
  return (
    <main className="page-content">
      <header className="page-title-row">
        <div>
          <div className="eyebrow">YOUR STUDIO / PEOPLE</div>
          <h1>
            Clients<span className="heading-period">.</span>
          </h1>
          <p className="page-subtitle">Save billing details to use them again.</p>
        </div>
        <BulkDeleteToolbar selectedCount={selectedIds.length} onDelete={() => deletion.requestDelete(selectedIds, `${selectedIds.length} selected client${selectedIds.length === 1 ? "" : "s"}`)} />
        <Button
          onClick={() => { void navigate({ to: "/clients/new" }); }}
        >
          <Plus />
          New client
        </Button>
      </header>
      {data.clients.length ? (
        <>
        <div className="record-toolbar">
          <RecordSearchInput value={filters.query} onChange={query => updateClientFilters(current => ({ ...current, query }))} placeholder="Search clients by name, email, or country…" label="Search clients" />
          <div className="record-toolbar-controls">
            <RecordFilterPopover activeCount={activeClientFilterCount} title="Client filters" onClear={clearClientFilters}>
              <section className="record-filter-section"><strong>Client type</strong><Select value={filters.type || "__all_types__"} onValueChange={value => updateClientFilters(current => ({ ...current, type: value === "__all_types__" ? "" : value as ClientSearchFilters["type"] }))}><SelectTrigger aria-label="Filter clients by type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="__all_types__">All types</SelectItem><SelectItem value="Business">Business</SelectItem><SelectItem value="Individual">Individual</SelectItem></SelectContent></Select></section>
              <section className="record-filter-section"><strong>Country</strong><Select value={filters.country || "__all_countries__"} onValueChange={value => updateClientFilters(current => ({ ...current, country: value === "__all_countries__" ? "" : value }))}><SelectTrigger aria-label="Filter clients by country"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="__all_countries__">All countries</SelectItem>{countries.map(country => <SelectItem key={country} value={country}>{country}</SelectItem>)}</SelectContent></Select></section>
            </RecordFilterPopover>
            <SavedFilterViews
              label="client"
              views={clientSavedViews.views}
              filters={{ type: filters.type, country: filters.country }}
              onApply={saved => updateClientFilters(current => ({ ...current, ...saved }))}
              onSave={clientSavedViews.saveView}
              onDelete={clientSavedViews.deleteView}
            />
          </div>
          <ActiveFilterChips filters={clientFilterChips} onClear={clearClientFilter} />
        </div>
        <SelectAllMatchingRecords selectedCount={selectedMatchingCount} totalCount={visibleClientIds.length} pageSize={clientPagination.pageSize} recordLabel="client" onSelectAll={() => selection.add(visibleClientIds)} />
        {visibleClients.length ? <div className="table-scroll ds-card">
          <table className="data-table clients-data-table">
            <thead>
              <tr>
                <th><span className="client-selection-header"><TableSelectionCheckbox label="Select all clients on this page" checked={clientPageSelection.allSelected ? true : clientPageSelection.someSelected ? "indeterminate" : false} onChange={checked => selection.togglePage(currentPageClientIds, checked)} />CLIENT</span></th>
                <th>EMAIL</th>
                <th>COUNTRY</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {clientPagination.pageItems.map((c) => (
                <tr key={c.id} className="invoice-record-row" onClick={(event) => {
                  if ((event.target as HTMLElement).closest("a, button, input, [role=checkbox]")) return;
                  void navigate({ to: "/clients/$clientId/edit", params: { clientId: c.id } });
                }}>
                  <td data-label="Client">
                    <div className="client-selection-cell">
                      <TableSelectionCheckbox label={`Select client ${c.company || c.name}`} checked={selectedIds.includes(c.id)} onChange={checked => selection.toggleRow(c.id, checked)} />
                      <div><Link className="invoice-table-link client-table-identity" to="/clients/$clientId/edit" params={{ clientId: c.id }} aria-label={`Open ${c.company || c.name} for editing`}>
                        {c.logo && <img src={c.logo} alt="" />}
                        <strong>{c.company || c.name}</strong>
                      </Link>
                      <span className="secondary">{c.name}</span></div>
                    </div>
                  </td>
                  <td data-label="Email">{c.email || "—"}</td>
                  <td data-label="Country">{c.country}</td>
                  <td data-label="Actions"><div className="row-actions"><RecordActionsMenu label={`client ${c.company || c.name}`} actions={[
                    { label: "Edit", icon: <Pencil size={15} />, onSelect: () => { void navigate({ to: "/clients/$clientId/edit", params: { clientId: c.id } }); } },
                    deleteRecordAction(() => deletion.requestDelete([c.id], `${c.company || c.name}${c.email ? ` · ${c.email}` : ""}`)),
                  ]} /></div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <TablePagination
            label="Client table"
            totalItems={clientPagination.totalItems}
            pageIndex={clientPagination.pageIndex}
            pageSize={clientPagination.pageSize}
            pageCount={clientPagination.pageCount}
            startItem={clientPagination.startItem}
            endItem={clientPagination.endItem}
            onPageChange={clientPagination.setPage}
            onPageSizeChange={clientPagination.setPageSize}
          />
        </div> : <NoRecordResults onClear={() => { clearClientFilters(); selection.clear(); }} />}
        </>
      ) : (
        <Empty title="Your client list is ready." />
      )}
      {deletion.dialog}
    </main>
  );
}
export function TemplatesPage() {
  const { data, saveBusiness, deleteTemplate } = useStudio();
  const [deleteTarget, setDeleteTarget] = useState<Template | null>(null);
  const removeTemplate = () => {
    if (!deleteTarget) return false;
    const removed = deleteTemplate(deleteTarget.id);
    if (!removed) { toast.error("Template could not be deleted. Check available storage."); return false; }
    toast.success("Template deleted");
    setDeleteTarget(null);
    return true;
  };
  return (
    <main className="page-content">
      <header className="page-title-row">
        <div>
          <div className="eyebrow">YOUR STUDIO / STYLE</div>
          <h1>
            Templates<span className="heading-period">.</span>
          </h1>
          <p className="page-subtitle">A considered starting point for every invoice.</p>
        </div>
      </header>
      <div className="template-grid">
        {data.templates.map((t) => {
          const invoice = data.invoices[0] ?? previewInvoice(data);
          return (
            <article className="template-card ds-card" key={t.id}>
              <div className="template-preview">
                <div className="template-preview-inner">
                  <InvoiceDocument
                    invoice={{
                      ...invoice,
                      business: data.business,
                      elements: t.elements,
                      paper: t.paper,
                    }}
                  />
                </div>
              </div>
              <div className="template-card-info">
                <div className="template-card-heading"><h2>{t.name}</h2><RecordActionsMenu label={`template ${t.name}`} actions={[
                  ...(t.id !== data.business.defaultTemplate ? [{ label: "Set as default", icon: <Check size={15} />, onSelect: () => {
                    if (saveBusiness({ ...data.business, defaultTemplate: t.id })) toast.success(`${t.name} set as the default template`);
                    else toast.error("Default template could not be saved");
                  } }] : []),
                  ...(t.id !== data.business.defaultTemplate && data.templates.length > 1 ? [{ label: "Delete", icon: <Trash2 size={15} />, destructive: true, onSelect: () => setDeleteTarget(t) }] : []),
                ]} /></div>
                <p>{t.description}</p>
                <span className="small-tag">
                  {t.id === data.business.defaultTemplate ? "DEFAULT" : "TEMPLATE"}
                </span>
              </div>
            </article>
          );
        })}
      </div>
      <ConfirmDeleteDialog open={deleteTarget !== null} onOpenChange={open => { if (!open) setDeleteTarget(null); }} title="Delete this template?" description="This removes the template from your saved styles. Existing invoices keep their current layout." itemName={deleteTarget?.name} deleteLabel="Delete template" onConfirm={removeTemplate} />
    </main>
  );
}
export function SettingsPage() {
  const { data, ready, saveBusiness, saveTaxPayment, replace, storageError } = useStudio();
  const [business, setBusiness] = useState(data.business);
  const [savedBusiness, setSavedBusiness] = useState(data.business);
  const [businessInitialized, setBusinessInitialized] = useState(false);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [activeSettingsSection, setActiveSettingsSection] = useState("settings-business");
  const settingsDirty = JSON.stringify(business) !== JSON.stringify(savedBusiness);
  useEffect(() => {
    if (!ready) return;
    if (!businessInitialized) {
      setBusiness(data.business);
      setSavedBusiness(data.business);
      setBusinessInitialized(true);
    } else if (!settingsDirty && JSON.stringify(savedBusiness) !== JSON.stringify(data.business)) {
      setBusiness(data.business);
      setSavedBusiness(data.business);
    }
  }, [data.business, ready, settingsDirty, businessInitialized, savedBusiness]);
  const saveSettings = () => {
    if (!businessInitialized || !settingsDirty || saving) return;
    setSaving(true);
    const persisted = saveBusiness(business);
    setSaving(false);
    if (persisted) {
      setSavedBusiness(business);
      toast.success("Settings saved");
    }
    else toast.error("Settings could not be saved");
  };
  const onSettingsTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const nextIndex = event.key === "ArrowRight" ? (index + 1) % settingsSections.length
      : event.key === "ArrowLeft" ? (index - 1 + settingsSections.length) % settingsSections.length
      : event.key === "Home" ? 0
      : event.key === "End" ? settingsSections.length - 1
      : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const next = settingsSections[nextIndex]!;
    setActiveSettingsSection(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };
  const uploadCompanyLogo = async (file?: File) => {
    if (!file) return;
    try {
      const logo = await prepareLogoImage(file);
      setBusiness((current) => ({ ...current, logo }));
      toast.success("Logo added. Save settings to apply it.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "This logo could not be read.");
    }
  };
  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `invoicely-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!validBackup(parsed)) throw new Error("This file is not a valid Invoicely backup.");
      const persisted = replace(parsed);
      setBusiness(parsed.business);
      setSavedBusiness(parsed.business);
      setMessage(
        persisted ? "Records imported." : "Records imported but could not be saved.",
      );
      if (persisted) toast.success("Records imported");
      else toast.error("Record import could not be saved");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not read this backup.");
    }
  };
  const companyLogoDrop = useFileDrop(file => { void uploadCompanyLogo(file); });
  const backupFileDrop = useFileDrop(file => { void importBackup(file); });
  if (!ready)
    return (
      <main className="page-content">
        <p>Loading your private studio…</p>
      </main>
    );
  return (
    <main className="page-content">
      <header className="page-title-row">
        <div>
          <div className="eyebrow">BUSINESS / CONFIGURATION</div>
          <h1>
            Business Settings<span className="heading-period">.</span>
          </h1>
          <p className="page-subtitle">Business identity, tax details, and invoice defaults.</p>
        </div>
        <Button onClick={saveSettings} disabled={!businessInitialized || !settingsDirty || saving}>
          <Save />
          {saving ? "Saving…" : "Save settings"}
        </Button>
      </header>
      <nav className="settings-tabs" role="tablist" aria-label="Business settings sections">
        {settingsSections.map((section, index) => (
          <button key={section.id} id={`tab-${section.id}`} type="button" role="tab" aria-selected={activeSettingsSection === section.id} aria-controls={`panel-${section.id}`} tabIndex={activeSettingsSection === section.id ? 0 : -1} onClick={() => setActiveSettingsSection(section.id)} onKeyDown={event => onSettingsTabKeyDown(event, index)}>
            {section.label}
          </button>
        ))}
      </nav>
      <section id="panel-settings-business" role="tabpanel" aria-labelledby="tab-settings-business" hidden={activeSettingsSection !== "settings-business"} className="settings-section settings-form ds-card">
        <h2 id="settings-business" className="settings-anchor">Your business</h2>
        <p>These details are saved into each new invoice as a snapshot.</p>
        <div className="form-grid">
          <Field label="Business name">
            <input
              value={business.name}
              onChange={(e) => setBusiness({ ...business, name: e.target.value })}
            />
          </Field>
          <Field label="Email">
            <input
              type="email"
              value={business.email}
              onChange={(e) => setBusiness({ ...business, email: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Billing address">
          <textarea
            value={business.address}
            onChange={(e) => setBusiness({ ...business, address: e.target.value })}
          />
        </Field>
        <div className="form-grid">
          <Field label="Phone">
            <input
              type="tel"
              value={business.phone}
              onChange={(e) => setBusiness({ ...business, phone: e.target.value })}
            />
          </Field>
          <Field label="Website">
            <input
              type="url"
              value={business.website}
              onChange={(e) => setBusiness({ ...business, website: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Company logo">
          <div className={`business-logo-upload file-drop-zone${companyLogoDrop.isDragging ? " is-file-dragging" : ""}`} {...companyLogoDrop.dropProps} role="group" aria-label="Drop a company logo image here">
            {business.logo && <img src={business.logo} alt="Saved company logo preview" />}
            <div className="business-logo-upload-action"><span className="upload-drop-hint">Drop an image here or</span><label className="file-upload-control"><ImageIcon size={14} /><span>Upload Logo</span><input aria-label="Upload company logo" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => { void uploadCompanyLogo(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label></div>
            {business.logo && <Button type="button" variant="ghost" onClick={() => setBusiness({ ...business, logo: "" })}>Remove saved logo</Button>}
          </div>
          <span className="field-hint">PNG, JPG, WebP, or GIF · up to 2 MB. New invoices use this saved image; existing invoices keep their copy.</span>
        </Field>
        <div className="form-grid">
          <Field label="FBN Number">
            <input
              value={business.registrationNumber}
              onChange={(e) => setBusiness({ ...business, registrationNumber: e.target.value })}
            />
          </Field>
          <Field label="Fiscal number">
            <input
              value={business.fiscalNumber}
              onChange={(e) => setBusiness({ ...business, fiscalNumber: e.target.value })}
            />
          </Field>
        </div>
      </section>
      <section id="panel-settings-tax" role="tabpanel" aria-labelledby="tab-settings-tax" hidden={activeSettingsSection !== "settings-tax"} className="settings-section settings-form ds-card">
        <h2>Tax profile</h2>
        <p>Business tax is estimated separately from invoice totals. Confirm your regime with ATK or an accountant.</p>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={business.vatRegistered}
            onChange={(e) => setBusiness({ ...business, vatRegistered: e.target.checked })}
          />
          Registered for Kosovo VAT
        </label>
        {business.vatRegistered && (
          <div className="form-grid">
            <Field label="VAT number">
              <input
                value={business.vatNumber}
                onChange={(e) => setBusiness({ ...business, vatNumber: e.target.value })}
              />
            </Field>
            <Field label="Registration effective date">
              <input
                type="date"
                value={business.vatDate}
                onChange={(e) => setBusiness({ ...business, vatDate: e.target.value })}
              />
            </Field>
            <ChoiceField label="Default VAT rate" value={business.defaultTreatment} onChange={(value) => setBusiness({ ...business, defaultTreatment: value as typeof business.defaultTreatment })} options={[{value:"standard",label:`Standard ${business.standardVatRate}%`},{value:"reduced",label:`Reduced ${business.reducedVatRate}%`}]} />
            <NumberField label="Standard VAT rate (%)" value={business.standardVatRate} onChange={(standardVatRate) => setBusiness({ ...business, standardVatRate })} min={0} max={100} step={0.5} />
            <NumberField label="Reduced VAT rate (%)" value={business.reducedVatRate} onChange={(reducedVatRate) => setBusiness({ ...business, reducedVatRate })} min={0} max={100} step={0.5} />
          </div>
        )}
        <NumberField label="VAT registration threshold (€)" value={business.vatRegistrationThreshold} onChange={(vatRegistrationThreshold) => setBusiness({ ...business, vatRegistrationThreshold })} min={1} step={1000} />
        <div className="form-grid">
          <Field label="Legal entity">
            <Select value={business.legalEntityType} onValueChange={(legalEntityType) => setBusiness({ ...business, legalEntityType: legalEntityType as typeof business.legalEntityType })}>
              <SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
                <SelectItem value="individual-business">Individual business (FBN)</SelectItem>
                <SelectItem value="company">Company</SelectItem>
                <SelectItem value="partnership">Partnership</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Income tax regime">
            <Select value={business.incomeTaxRegime} onValueChange={(incomeTaxRegime) => setBusiness({ ...business, incomeTaxRegime: incomeTaxRegime as typeof business.incomeTaxRegime })}>
              <SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
                <SelectItem value="unconfigured">Choose / not configured</SelectItem>
                <SelectItem value="gross-turnover">Quarterly gross income</SelectItem>
                <SelectItem value="net-profit">Net profit estimate</SelectItem>
                <SelectItem value="corporate">Corporate income tax</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Business activity">
            <Select value={business.activityType} onValueChange={(activityType) => setBusiness({ ...business, activityType: activityType as typeof business.activityType, grossTaxRate: activityType === "trade" ? 3 : activityType === "services" ? 9 : business.grossTaxRate })}>
              <SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
                <SelectItem value="services">Services / professional</SelectItem>
                <SelectItem value="trade">Trade / commercial</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <NumberField label="Expected annual gross income (€)" value={business.annualGrossIncome} onChange={(annualGrossIncome) => setBusiness({ ...business, annualGrossIncome })} min={0} step={500} />
          {business.incomeTaxRegime === "gross-turnover" && <NumberField label="Quarterly gross tax rate (%)" value={business.grossTaxRate} onChange={(grossTaxRate) => setBusiness({ ...business, grossTaxRate })} min={0} max={100} step={0.5} />}
          {business.incomeTaxRegime === "net-profit" || business.incomeTaxRegime === "corporate" ? <>
            <NumberField label="Estimated quarterly taxable profit (€)" value={business.estimatedQuarterlyTaxableProfit} onChange={(estimatedQuarterlyTaxableProfit) => setBusiness({ ...business, estimatedQuarterlyTaxableProfit })} min={0} step={100} />
            <NumberField label="Estimated income tax rate (%)" value={business.incomeTaxRate} onChange={(incomeTaxRate) => setBusiness({ ...business, incomeTaxRate })} min={0} max={100} step={0.5} />
          </> : null}
          <NumberField label="Pension contribution rate (%)" value={business.pensionRate} onChange={(pensionRate) => setBusiness({ ...business, pensionRate })} min={10} max={30} step={0.5} />
          <NumberField label="Estimated quarterly pension base (€)" value={business.estimatedQuarterlyPensionBase} onChange={(estimatedQuarterlyPensionBase) => setBusiness({ ...business, estimatedQuarterlyPensionBase })} min={0} step={100} />
          <NumberField label="Minimum quarterly pension (€)" value={business.minimumQuarterlyPension} onChange={(minimumQuarterlyPension) => setBusiness({ ...business, minimumQuarterlyPension })} min={0} step={10} />
        </div>
        <p className="field-hint">Quarterly gross-income estimates use 3% for trade or 9% for services, with minimum €37.50 when a quarter has income. Eligibility depends on entity type and annual gross income (individual businesses up to €50,000; small corporations up to €30,000). Pension contributions are tracked separately; update the minimum when the wage regulation changes. This is a planning estimate, not a filing.</p>
        <TaxQuarterlySummary business={business} invoices={data.invoices} payments={data.taxPayments} year={new Date().getFullYear()} onPaymentChange={saveTaxPayment} />
      </section>
      <section id="panel-settings-payment" role="tabpanel" aria-labelledby="tab-settings-payment" hidden={activeSettingsSection !== "settings-payment"} className="settings-section settings-form ds-card">
        <h2>Payment & invoice defaults</h2>
        <h3 className="settings-subheading">Local bank account</h3>
        <div className="form-grid">
          <Field label="Bank name">
            <input
              value={business.bankName}
              onChange={(e) => setBusiness({ ...business, bankName: e.target.value })}
            />
          </Field>
          <Field label="IBAN">
            <input
              value={business.iban}
              onChange={(e) => setBusiness({ ...business, iban: e.target.value })}
            />
          </Field>
          <Field label="SWIFT / BIC">
            <input
              value={business.swift}
              onChange={(e) => setBusiness({ ...business, swift: e.target.value })}
            />
          </Field>
          <ChoiceField label="Currency" value={business.currency} onChange={(value) => setBusiness({ ...business, currency: value as typeof business.currency })} options={["EUR","USD","GBP","CHF"].map(value => ({value,label:value}))} />
          <Field label="Invoice prefix">
            <input
              value={business.prefix}
              onChange={(e) => setBusiness({ ...business, prefix: e.target.value })}
            />
          </Field>
          <NumberField
            label="Next invoice number"
            value={business.nextNumber}
            onChange={(nextNumber) => setBusiness({ ...business, nextNumber })}
            step={1}
            min={1}
          />
          <NumberField
            label="Payment terms (days)"
            value={business.paymentTerms}
            onChange={(paymentTerms) => setBusiness({ ...business, paymentTerms })}
            step={1}
            max={365}
          />
        </div>
        <h3 className="settings-subheading">Payoneer</h3>
        <p className="field-hint">Saved to your business profile and copied to new Payoneer invoices.</p>
        <div className="form-grid">
          <Field label="Payoneer email"><input type="email" autoComplete="email" value={business.payoneerEmail} onChange={(e) => setBusiness({ ...business, payoneerEmail: e.target.value })} placeholder="payments@example.com" /></Field>
          <Field label="Customer ID"><input value={business.payoneerCustomerId} onChange={(e) => setBusiness({ ...business, payoneerCustomerId: e.target.value })} placeholder="Optional" /></Field>
          <Field label="Additional payment information" className="field-span"><textarea value={business.payoneerInstructions} onChange={(e) => setBusiness({ ...business, payoneerInstructions: e.target.value })} placeholder="Payment reference, preferred currency, or other instructions" /></Field>
        </div>
        <ChoiceField label="Default invoice template" value={business.defaultTemplate} onChange={(defaultTemplate) => setBusiness({ ...business, defaultTemplate })} options={data.templates.map(template => ({value:template.id,label:template.name}))} />
        <Field label="Default payment instructions">
          <textarea
            value={business.notes}
            onChange={(e) => setBusiness({ ...business, notes: e.target.value })}
          />
        </Field>
        <Field label="Default legal terms">
          <textarea value={business.legalTerms} onChange={(e) => setBusiness({ ...business, legalTerms: e.target.value })} placeholder="Optional service, delivery, or late-payment terms" />
        </Field>
      </section>
      <section id="panel-settings-portability" role="tabpanel" aria-labelledby="tab-settings-portability" hidden={activeSettingsSection !== "settings-portability"} className="settings-section ds-card">
        <h2>Data portability</h2>
        <p>Download a portable copy of your studio data or restore records from a file.</p>
        <div className="backup-actions">
          <Button variant="outline" onClick={exportBackup}>
            <Download />
            Export data
          </Button>
          <div className={`backup-drop-zone file-drop-zone${backupFileDrop.isDragging ? " is-file-dragging" : ""}`} {...backupFileDrop.dropProps} role="group" aria-label="Drop an Invoicely JSON backup here">
            <span className="upload-drop-hint">Drop a JSON backup here or</span>
            <label className="button button-outline file-upload-control">
            <CloudUpload size={15} />
            Upload Backup
            <input
              type="file"
              accept="application/json,.json"
              aria-label="Upload Invoicely JSON backup"
              onChange={(e) => { void importBackup(e.target.files?.[0]); e.currentTarget.value = ""; }}
            />
          </label>
          </div>
        </div>
      </section>
      <div className="settings-save-row"><span role="status">{settingsDirty ? "Unsaved settings changes" : "All settings saved"}</span></div>
      {storageError && (
        <p className="notice" role="alert">
          {storageError}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </main>
  );
}
function Empty({ title }: { title: string }) {
  return (
    <div className="collection-empty">
      <FileText />
      <h2>{title}</h2>
      <p>Create your first invoice to start your records.</p>
    </div>
  );
}

function TaxQuarterlySummary({ business, invoices, payments, year, onPaymentChange }: { business: Business; invoices: Invoice[]; payments: { year:number; quarter:number; incomeTaxPaid:number; pensionPaid:number; updatedAt?: string }[]; year: number; onPaymentChange: (payment: {year:number;quarter:number;incomeTaxPaid:number;pensionPaid:number}) => boolean }) {
  const summary = quarterlyTaxEstimate(business, invoices, year);
  const savePayment = (payment: {year:number;quarter:number;incomeTaxPaid:number;pensionPaid:number}) => {
    if (onPaymentChange(payment)) toast.success("Quarterly payment updated");
    else toast.error("Quarterly payment could not be saved");
  };
  return (
    <div className="tax-summary" aria-live="polite">
      <div className="tax-summary-heading">
        <div><span className="eyebrow">ESTIMATE · {year}</span><h3>Business tax reserve</h3></div>
        <span className="tax-separate-label">Separate from customer invoices</span>
      </div>
      {!summary.configured ? <p>Choose a tax regime to see a quarterly estimate.</p> : business.incomeTaxRegime === "gross-turnover" && !summary.eligible ? <p>The selected gross-income regime does not match this entity type and entered turnover threshold. Review your applicable regime with ATK.</p> : (
        <>
          <div className="tax-quarter-grid">{summary.quarters.map((quarter) => {
            const record = payments.find(payment => payment.year === year && payment.quarter === quarter.quarter);
            const due = ["15 Apr","15 Jul","15 Oct",`15 Jan ${year + 1}`][quarter.quarter - 1];
            return <div className="tax-quarter" key={quarter.quarter}><span>Q{quarter.quarter} · due {due}</span><strong>{quarter.incomeTax === null ? "Configure regime" : formatMoney(quarter.incomeTax)}</strong><small>{business.incomeTaxRegime === "gross-turnover" ? "income tax reserve" : "configured profit estimate"}</small><small>{formatMoney(quarter.pension)} pension estimate</small><label>Tax paid<input aria-label={`Q${quarter.quarter} income tax paid`} type="number" min="0" step="0.01" defaultValue={record?.incomeTaxPaid ?? 0} onBlur={event => savePayment({year,quarter:quarter.quarter,incomeTaxPaid:Number(event.target.value) || 0,pensionPaid:record?.pensionPaid ?? 0})} /></label><label>Pension paid<input aria-label={`Q${quarter.quarter} pension paid`} type="number" min="0" step="0.01" defaultValue={record?.pensionPaid ?? 0} onBlur={event => savePayment({year,quarter:quarter.quarter,incomeTaxPaid:record?.incomeTaxPaid ?? 0,pensionPaid:Number(event.target.value) || 0})} /></label></div>;
          })}</div>
          <div className="tax-summary-total"><span>Annual planning reserve</span><strong>{formatMoney(summary.incomeTaxTotal + summary.pensionTotal)}</strong><span>Income tax reserve {formatMoney(summary.incomeTaxTotal)} · Pension reserve {formatMoney(summary.pensionTotal)} · Payments recorded {formatMoney(payments.filter(payment => payment.year === year).reduce((sum,payment) => sum + payment.incomeTaxPaid + payment.pensionPaid,0))}</span></div>
        </>
      )}
    </div>
  );
}
