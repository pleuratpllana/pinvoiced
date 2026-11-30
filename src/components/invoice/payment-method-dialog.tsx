import { Banknote, CircleDollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PaymentMethod } from "@/lib/invoice/model";

export function PaymentMethodDialog({ open, onOpenChange, onSelect, bankName, iban, payoneerEmail }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (method: PaymentMethod) => void;
  bankName: string;
  iban: string;
  payoneerEmail: string;
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="payment-method-dialog">
    <DialogHeader><DialogTitle>How would you like to get paid?</DialogTitle><DialogDescription>We’ll add the saved payment details to this invoice. You can still edit them in the invoice editor.</DialogDescription></DialogHeader>
    <div className="payment-method-options">
      <button type="button" className="payment-method-option" onClick={() => onSelect("bank")}>
        <span className="payment-method-icon"><Banknote size={19} /></span><span><strong>Local bank account</strong><small>{bankName || "Your saved bank details"}{iban ? ` · ${iban.slice(-4).padStart(iban.length, "•")}` : ""}</small></span>
      </button>
      <button type="button" className="payment-method-option" onClick={() => onSelect("payoneer")}>
        <span className="payment-method-icon"><CircleDollarSign size={19} /></span><span><strong>Payoneer</strong><small>{payoneerEmail || "Your saved Payoneer details"}</small></span>
      </button>
    </div>
    <DialogFooter><Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button></DialogFooter>
  </DialogContent></Dialog>;
}
