import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shared primary action for starting a new invoice. */
export function CreateInvoiceButton({ onClick }: { onClick: () => void }) {
  return (
    <Button size="lg" onClick={onClick}>
      <Plus />
      Create invoice
    </Button>
  );
}
