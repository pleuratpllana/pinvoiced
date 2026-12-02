import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { invoicePdfFilename } from "./document";
import type { Invoice } from "@/lib/invoice/model";

type SendState = "idle" | "loading" | "success" | "error";

export function SendInvoiceDialog({ open, onOpenChange, invoice }: { open: boolean; onOpenChange: (open: boolean) => void; invoice: Invoice }) {
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<SendState>("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setRecipient(invoice.client?.email ?? "");
    setSubject(`Invoice ${invoice.number}`);
    setMessage(`Hello ${invoice.client?.name || invoice.client?.company || "there"},\n\nPlease find attached invoice ${invoice.number}. If you have any questions, feel free to get in touch.\n\nBest regards,\n${invoice.business.name || "Your business"}`);
    setState("idle");
    setError("");
  }, [open, invoice]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (!recipient.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.trim())) {
      setState("error");
      setError("Enter a valid recipient email address.");
      return;
    }
    setState("loading");
    await new Promise(resolve => window.setTimeout(resolve, 650));
    // UI preview only: no email is sent until a delivery service is connected.
    setState("success");
  };

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[540px]">
    <DialogHeader><DialogTitle>Send invoice</DialogTitle><DialogDescription>Review the email details and invoice attachment before sending.</DialogDescription></DialogHeader>
    <form onSubmit={event => void submit(event)} className="space-y-4">
      <div className="space-y-1.5"><label htmlFor="send-invoice-recipient" className="text-sm font-medium">Recipient</label><Input id="send-invoice-recipient" type="email" required value={recipient} onChange={event => { setRecipient(event.target.value); if (state === "error") setState("idle"); }} placeholder="client@example.com" /></div>
      <div className="space-y-1.5"><label htmlFor="send-invoice-subject" className="text-sm font-medium">Subject</label><Input id="send-invoice-subject" required value={subject} onChange={event => setSubject(event.target.value)} /></div>
      <div className="space-y-1.5"><label htmlFor="send-invoice-message" className="text-sm font-medium">Message</label><Textarea id="send-invoice-message" required rows={6} className="resize-y" value={message} onChange={event => setMessage(event.target.value)} /></div>
      <div className="space-y-1.5"><span className="text-sm font-medium">Attachment</span><div className="flex items-center gap-3 rounded-md border bg-muted/30 p-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-background text-muted-foreground"><FileText size={18} /></span><span className="min-w-0 flex-1"><strong className="block truncate text-sm">{invoicePdfFilename(invoice)}</strong><small className="text-muted-foreground">Invoice PDF · Preview attachment</small></span></div></div>
      {state === "error" && <p role="alert" className="flex items-center gap-2 text-sm text-destructive"><AlertCircle size={16} />{error}</p>}
      {state === "success" && <p role="status" className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={16} className="mt-0.5 shrink-0" /><span><strong className="block">Ready to send</strong>Email delivery isn’t connected yet. Your message and attachment are prepared.</span></p>}
      <DialogFooter className="gap-2 sm:gap-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={state === "loading" || state === "success"}>{state === "loading" && <LoaderCircle className="animate-spin" />}{state === "loading" ? "Preparing…" : "Send Invoice"}</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}
