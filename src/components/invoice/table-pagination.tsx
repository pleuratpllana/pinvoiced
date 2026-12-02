import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function TablePagination({
  label,
  totalItems,
  pageIndex,
  pageSize,
  pageCount,
  startItem,
  endItem,
  onPageChange,
  onPageSizeChange,
}: {
  label: string;
  totalItems: number;
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  startItem: number;
  endItem: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const pageSizeLabelId = `${label.toLowerCase().replaceAll(/\s+/g, "-")}-page-size-label`;
  return <nav className="table-pagination" aria-label={`${label} pagination`}>
    <p className="table-pagination-range" aria-live="polite">
      Showing <strong>{startItem}–{endItem}</strong> of <strong>{totalItems}</strong>
    </p>
    <div className="table-pagination-controls">
      <div className="table-page-size">
        <span id={pageSizeLabelId}>Rows per page</span>
        <Select value={String(pageSize)} onValueChange={value => onPageSizeChange(Number(value))}>
          <SelectTrigger aria-labelledby={pageSizeLabelId} className="table-page-size-trigger"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="10">10</SelectItem>
            <SelectItem value="25">25</SelectItem>
            <SelectItem value="50">50</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <span className="table-pagination-current" aria-live="polite">Page {pageIndex + 1} of {Math.max(1, pageCount)}</span>
      <Button type="button" variant="outline" size="icon" aria-label="Previous page" disabled={pageIndex === 0} onClick={() => onPageChange(pageIndex - 1)}><ChevronLeft size={15} /></Button>
      <Button type="button" variant="outline" size="icon" aria-label="Next page" disabled={pageIndex >= pageCount - 1} onClick={() => onPageChange(pageIndex + 1)}><ChevronRight size={15} /></Button>
    </div>
  </nav>;
}
