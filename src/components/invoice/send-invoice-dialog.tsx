import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, LoaderCircle, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Invoice } from "@/lib/invoice/model";

type SendState = "idle" | "loading" | "success" | "error";

function formatFileSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

export function SendInvoiceDialog({ open, onOpenChange, invoice }: { open: boolean; onOpenChange: (open: boolean) => void; invoice: Invoice }) {
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentError, setAttachmentError] = useState("");
  const [state, setState] = useState<SendState>("idle");
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setRecipient(invoice.client?.email ?? "");
    setSubject(`Invoice ${invoice.number}`);
    setMessage(`Hello ${invoice.client?.name || invoice.client?.company || "there"},\n\nPlease find attached invoice ${invoice.number}. If you have any questions, feel free to get in touch.\n\nBest regards,\n${invoice.business.name || "Your business"}`);
    setAttachment(null);
    setAttachmentError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    setState("idle");
    setError("");
  }, [open, invoice]);

  const selectAttachment = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    event.currentTarget.value = "";
    if (state === "error" || state === "success") setState("idle");
    setError("");
    setAttachment(null);
    setAttachmentError("");
    const isPdfName = file.name.toLowerCase().endsWith(".pdf");
    const hasPdfType = !file.type || file.type === "application/pdf";
    const header = await file.slice(0, 1024).text();
    if (!isPdfName || !hasPdfType) {
      setAttachmentError("Choose a PDF file.");
      return;
    }
    if (!header.includes("%PDF-")) {
      setAttachmentError("This file does not appear to be a valid PDF.");
      return;
    }
    setAttachment(file);
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (!recipient.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.trim())) {
      setState("error");
      setError("Enter a valid recipient email address.");
      return;
    }
    if (!attachment) {
      setState("error");
      setError("Choose a valid PDF attachment before continuing.");
      return;
    }
    setState("loading");
    await new Promise(resolve => window.setTimeout(resolve, 650));
    // UI preview only: no email is sent until a delivery service is connected.
    setState("success");
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setAttachment(null);
      setAttachmentError("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
    onOpenChange(nextOpen);
  };

  return <Dialog open={open} onOpenChange={handleOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[540px]">
    <DialogHeader><DialogTitle>Send invoice</DialogTitle><DialogDescription>Review the email details and invoice attachment before sending.</DialogDescription></DialogHeader>
    <form onSubmit={event => void submit(event)} className="space-y-4">
      <div className="space-y-1.5"><label htmlFor="send-invoice-recipient" className="text-sm font-medium">Recipient</label><Input id="send-invoice-recipient" type="email" required value={recipient} onChange={event => { setRecipient(event.target.value); if (state === "error") setState("idle"); }} placeholder="client@example.com" /></div>
      <div className="space-y-1.5"><label htmlFor="send-invoice-subject" className="text-sm font-medium">Subject</label><Input id="send-invoice-subject" required value={subject} onChange={event => setSubject(event.target.value)} /></div>
      <div className="space-y-1.5"><label htmlFor="send-invoice-message" className="text-sm font-medium">Message</label><Textarea id="send-invoice-message" required rows={6} className="resize-y" value={message} onChange={event => setMessage(event.target.value)} /></div>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Attachment</span>
        <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" className="sr-only" aria-label="Choose invoice PDF attachment" onChange={event => { void selectAttachment(event); }} />
        {attachment ? <>
          <div className="flex items-center gap-3 rounded-md border bg-muted/30 p-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-background text-muted-foreground"><FileText size={18} /></span>
            <span className="min-w-0 flex-1"><strong className="block truncate text-sm">{attachment.name}</strong><small className="text-muted-foreground">PDF · {formatFileSize(attachment.size)}</small></span>
            <Button type="button" variant="ghost" size="icon" aria-label="Remove PDF attachment" onClick={() => { setAttachment(null); setAttachmentError(""); setState("idle"); }}><Trash2 size={16} /></Button>
          </div>
          <div className="flex justify-end"><Button type="button" variant="ghost" size="sm" onClick={() => fileInputRef.current?.click()}>Replace PDF</Button></div>
        </> : <div className="rounded-md border border-dashed p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground"><FileText size={17} className="shrink-0" /><span>Choose the invoice PDF you saved</span></span>
            <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}><Upload size={15} />Choose PDF</Button>
          </div>
        </div>}
        {attachmentError ? <p role="alert" className="flex items-center gap-2 text-sm text-destructive"><AlertCircle size={15} />{attachmentError}</p> : !attachment && <p className="text-xs text-muted-foreground">PDF files only · Select the PDF saved from the print dialog.</p>}
      </div>
      {state === "error" && <p role="alert" className="flex items-center gap-2 text-sm text-destructive"><AlertCircle size={16} />{error}</p>}
      {state === "success" && <p role="status" className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={16} className="mt-0.5 shrink-0" /><span><strong className="block">Ready to send</strong>Email delivery isn’t connected yet. Your message and selected PDF are prepared.</span></p>}
      <DialogFooter className="gap-2 sm:gap-2"><Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>Cancel</Button><Button type="submit" disabled={!attachment || state === "loading" || state === "success"}>{state === "loading" && <LoaderCircle className="animate-spin" />}{state === "loading" ? "Preparing…" : "Send Invoice"}</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}
