import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, LoaderCircle, Sparkles, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Invoice } from "@/lib/invoice/model";
import { calculate, formatMoney } from "@/lib/invoice/model";
import { isEmailWritingSuggestion, type EmailWritingSuggestion } from "@/lib/ai/assist-types";
import { supabase } from "@/integrations/supabase/client";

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
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiSuggestion, setAiSuggestion] = useState<EmailWritingSuggestion | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const submissionInProgress = useRef(false);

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
    setAiLoading(false);
    setAiError("");
    setAiSuggestion(null);
  }, [open, invoice]);

  const requestEmailSuggestion = async () => {
    if (aiLoading || state === "loading" || state === "success") return;
    setAiLoading(true);
    setAiError("");
    setAiSuggestion(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sign in to use AI email writing.");
      const totals = calculate(invoice);
      const response = await fetch("/api/ai-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          mode: "email-writing",
          invoice: {
            number: invoice.number,
            clientName: invoice.client?.name || invoice.client?.company || "",
            businessName: invoice.business.name || "",
            currency: invoice.currency,
            total: formatMoney(totals.total, invoice.currency),
            dueDate: invoice.dueDate || "",
          },
        }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
          ? result.error : "The email suggestion could not be created. Please try again.";
        throw new Error(message);
      }
      if (!result || typeof result !== "object" || !("suggestion" in result) || !isEmailWritingSuggestion(result.suggestion)) {
        throw new Error("The email suggestion could not be validated. Please try again.");
      }
      setAiSuggestion(result.suggestion);
    } catch (suggestionError) {
      setAiError(suggestionError instanceof Error ? suggestionError.message : "AI email writing is temporarily unavailable.");
    } finally {
      setAiLoading(false);
    }
  };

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
    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      setAttachmentError("Choose a PDF file no larger than 10 MB.");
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
    if (submissionInProgress.current || state === "loading" || state === "success") return;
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
    submissionInProgress.current = true;
    setState("loading");
    try {
      let session: Awaited<ReturnType<typeof supabase.auth.getSession>>["data"]["session"];
      try {
        ({ data: { session } } = await supabase.auth.getSession());
      } catch {
        throw new Error("Your session could not be verified. Sign in and try again.");
      }
      if (!session?.access_token) throw new Error("Sign in to send this invoice.");

      const formData = new FormData();
      formData.append("recipient", recipient.trim());
      formData.append("subject", subject.trim());
      formData.append("message", message);
      formData.append("attachment", attachment, attachment.name);

      let response: Response;
      try {
        response = await fetch("/api/send-invoice", {
          method: "POST",
          headers: { Authorization: `Bearer ${session.access_token}` },
          body: formData,
        });
      } catch {
        throw new Error("The invoice could not be sent. Check your connection and try again.");
      }
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = result && typeof result === "object" && "error" in result && typeof result.error === "string"
          ? result.error
          : "The invoice could not be sent. Please try again.";
        throw new Error(message);
      }
      setState("success");
    } catch (sendError) {
      setState("error");
      setError(sendError instanceof Error ? sendError.message : "The invoice could not be sent. Please try again.");
    } finally {
      submissionInProgress.current = false;
    }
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
      <div className="space-y-1.5"><label htmlFor="send-invoice-recipient" className="text-sm font-medium">Recipient</label><Input id="send-invoice-recipient" type="email" required disabled={state === "loading"} value={recipient} onChange={event => { setRecipient(event.target.value); if (state === "error") setState("idle"); }} placeholder="client@example.com" /></div>
      <div className="space-y-1.5"><label htmlFor="send-invoice-subject" className="text-sm font-medium">Subject</label><Input id="send-invoice-subject" required disabled={state === "loading"} value={subject} onChange={event => setSubject(event.target.value)} /></div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2"><label htmlFor="send-invoice-message" className="text-sm font-medium">Message</label><Button type="button" variant="ghost" size="sm" disabled={aiLoading || state === "loading" || state === "success"} onClick={() => void requestEmailSuggestion()}>{aiLoading ? <LoaderCircle className="animate-spin" /> : <Sparkles size={15} />}{aiLoading ? "Writing…" : "Suggest with AI"}</Button></div>
        <Textarea id="send-invoice-message" required disabled={state === "loading"} rows={6} className="resize-y" value={message} onChange={event => setMessage(event.target.value)} />
        {aiError && <p role="alert" className="flex items-center gap-2 text-sm text-destructive"><AlertCircle size={15} />{aiError}</p>}
        {aiSuggestion && <div className="space-y-2 rounded-md border bg-muted/30 p-3">
          <p className="text-sm font-medium">Suggested email</p>
          <p className="text-sm"><strong>Subject:</strong> {aiSuggestion.subject}</p>
          <p className="whitespace-pre-wrap text-sm text-muted-foreground">{aiSuggestion.message}</p>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" size="sm" onClick={() => setAiSuggestion(null)}>Dismiss</Button><Button type="button" size="sm" onClick={() => { setSubject(aiSuggestion.subject); setMessage(aiSuggestion.message); setAiSuggestion(null); }}>Apply suggestion</Button></div>
        </div>}
      </div>
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Attachment</span>
        <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" disabled={state === "loading"} className="sr-only" aria-label="Choose invoice PDF attachment" onChange={event => { void selectAttachment(event); }} />
        {attachment ? <>
          <div className="flex items-center gap-3 rounded-md border bg-muted/30 p-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-background text-muted-foreground"><FileText size={18} /></span>
            <span className="min-w-0 flex-1"><strong className="block truncate text-sm">{attachment.name}</strong><small className="text-muted-foreground">PDF · {formatFileSize(attachment.size)}</small></span>
            <Button type="button" variant="ghost" size="icon" disabled={state === "loading"} aria-label="Remove PDF attachment" onClick={() => { setAttachment(null); setAttachmentError(""); setState("idle"); }}><Trash2 size={16} /></Button>
          </div>
          <div className="flex justify-end"><Button type="button" variant="ghost" size="sm" disabled={state === "loading"} onClick={() => fileInputRef.current?.click()}>Replace PDF</Button></div>
        </> : <div className="rounded-md border border-dashed p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground"><FileText size={17} className="shrink-0" /><span>Choose the invoice PDF you saved</span></span>
            <Button type="button" variant="outline" size="sm" disabled={state === "loading"} onClick={() => fileInputRef.current?.click()}><Upload size={15} />Choose PDF</Button>
          </div>
        </div>}
        {attachmentError ? <p role="alert" className="flex items-center gap-2 text-sm text-destructive"><AlertCircle size={15} />{attachmentError}</p> : !attachment && <p className="text-xs text-muted-foreground">PDF files only · Select the PDF saved from the print dialog.</p>}
      </div>
      {state === "error" && <p role="alert" className="flex items-center gap-2 text-sm text-destructive"><AlertCircle size={16} />{error}</p>}
      {state === "success" && <p role="status" className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={16} className="mt-0.5 shrink-0" /><span><strong className="block">Invoice sent</strong>The invoice email was accepted by the email service.</span></p>}
      <DialogFooter className="gap-2 sm:gap-2"><Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>Cancel</Button><Button type="submit" disabled={!attachment || state === "loading" || state === "success"}>{state === "loading" && <LoaderCircle className="animate-spin" />}{state === "loading" ? "Sending…" : "Send Invoice"}</Button></DialogFooter>
    </form>
  </DialogContent></Dialog>;
}
