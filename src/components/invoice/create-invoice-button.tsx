import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shared primary action for starting a new invoice. */
export function CreateInvoiceButton({
  onClick,
  label = "Create Invoice",
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <Button className="create-invoice-button" onClick={onClick}>
      <Plus />
      {label}
    </Button>
  );
}
