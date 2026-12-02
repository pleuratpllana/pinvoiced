import { createClient } from "@supabase/supabase-js";

const MAX_PDF_BYTES = 10 * 1024 * 1024;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function jsonResponse(status: number, body: Record<string, string>) {
  return Response.json(body, { status });
}

function base64FromBytes(bytes: Uint8Array) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character]!,
  );
}

async function logBrevoSenderResponseFailure(response: Response): Promise<string | undefined> {
  let safeBody: { code: string } | undefined;
  try {
    const body: unknown = await response.clone().json();
    if (
      body &&
      typeof body === "object" &&
      "code" in body &&
      typeof body.code === "string" &&
      /^[a-zA-Z0-9_-]{1,64}$/.test(body.code)
    ) {
      safeBody = { code: body.code };
    }
  } catch {
    // Omit unparseable provider content; it may contain personal or sensitive data.
  }
  console.error("[Brevo] Sender verification response failed", {
    status: response.status,
    ...(safeBody ? { body: safeBody } : {}),
  });
  return safeBody?.code;
}

export async function sendInvoiceRequest(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return jsonResponse(403, { error: "This request is not allowed." });
  }

  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
  const supabaseUrl = process.env["SUPABASE_URL"];
  const supabaseKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!token || token.split(".").length !== 3 || !supabaseUrl || !supabaseKey) {
    return jsonResponse(401, { error: "Sign in to send this invoice." });
  }

  const authClient = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const claimsResult = await authClient.auth.getClaims(token).catch(() => null);
  if (!claimsResult) {
    return jsonResponse(503, { error: "Authentication is temporarily unavailable." });
  }
  const { data: claimsData, error: claimsError } = claimsResult;
  if (claimsError || !claimsData?.claims?.sub) {
    return jsonResponse(401, { error: "Your session has expired. Sign in and try again." });
  }

  const brevoApiKey = process.env["BREVO_API_KEY"];
  const senderEmail = process.env["BREVO_SENDER_EMAIL"]?.trim().toLowerCase();
  const senderName = process.env["BREVO_SENDER_NAME"]?.trim();
  if (
    !brevoApiKey ||
    !senderEmail ||
    !EMAIL_PATTERN.test(senderEmail) ||
    !senderName ||
    senderName.length > 70
  ) {
    return jsonResponse(503, { error: "Email sending is not configured yet." });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_PDF_BYTES + 64 * 1024) {
    return jsonResponse(413, { error: "The PDF must be 10 MB or smaller." });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonResponse(400, { error: "The email details could not be read." });
  }

  const recipient = form.get("recipient");
  const subject = form.get("subject");
  const message = form.get("message");
  const attachment = form.get("attachment");
  if (
    typeof recipient !== "string" ||
    !EMAIL_PATTERN.test(recipient.trim()) ||
    recipient.length > 254 ||
    typeof subject !== "string" ||
    !subject.trim() ||
    subject.length > 200 ||
    typeof message !== "string" ||
    !message.trim() ||
    message.length > 10_000
  ) {
    return jsonResponse(400, {
      error: "Check the recipient, subject, and message and try again.",
    });
  }
  if (!(attachment instanceof File)) {
    return jsonResponse(400, { error: "Choose a valid PDF attachment before sending." });
  }
  if (
    !attachment.name.toLowerCase().endsWith(".pdf") ||
    (attachment.type !== "" && attachment.type !== "application/pdf") ||
    attachment.size === 0 ||
    attachment.size > MAX_PDF_BYTES
  ) {
    return jsonResponse(400, { error: "Choose a PDF file no larger than 10 MB." });
  }

  const bytes = new Uint8Array(await attachment.arrayBuffer());
  const pdfHeader = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 1024)));
  if (!pdfHeader.includes("%PDF-")) {
    return jsonResponse(400, { error: "The selected file is not a valid PDF." });
  }

  const brevoHeaders = { "api-key": brevoApiKey, accept: "application/json" };
  let sendersResponse: Response;
  try {
    sendersResponse = await fetch("https://api.brevo.com/v3/senders", {
      headers: brevoHeaders,
    });
  } catch {
    return jsonResponse(502, { error: "The email service is temporarily unavailable." });
  }
  if (!sendersResponse.ok) {
    const providerCode = await logBrevoSenderResponseFailure(sendersResponse);
    return jsonResponse(502, {
      error: `The configured sender could not be verified with the email service (Brevo HTTP ${sendersResponse.status}${providerCode ? `, ${providerCode}` : ""}).`,
    });
  }

  let senderIsActive = false;
  try {
    const senderData: unknown = await sendersResponse.json();
    if (
      senderData &&
      typeof senderData === "object" &&
      "senders" in senderData &&
      Array.isArray(senderData.senders)
    ) {
      senderIsActive = senderData.senders.some(
        (sender: unknown) =>
          sender &&
          typeof sender === "object" &&
          "email" in sender &&
          typeof sender.email === "string" &&
          sender.email.toLowerCase() === senderEmail &&
          "active" in sender &&
          sender.active === true,
      );
    }
  } catch {
    console.error("[Brevo] Sender verification response was not valid JSON", {
      status: sendersResponse.status,
    });
    return jsonResponse(502, {
      error: `The configured sender could not be verified with the email service (Brevo HTTP ${sendersResponse.status}; invalid response format).`,
    });
  }
  if (!senderIsActive) {
    return jsonResponse(503, {
      error: "Verify and activate the configured sender address in Brevo before sending.",
    });
  }

  const filename =
    attachment.name
      .split("")
      .map((character) =>
        /[\\/]/.test(character) ||
        character.charCodeAt(0) < 32 ||
        character.charCodeAt(0) === 127
          ? "_"
          : character,
      )
      .join("")
      .slice(0, 180) || "invoice.pdf";
  const plainMessage = message.trim();
  const htmlMessage = `<html><body><p>${escapeHtml(plainMessage).replace(/\r?\n/g, "<br>")}</p></body></html>`;
  let brevoResponse: Response;
  try {
    brevoResponse = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { ...brevoHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        sender: { email: senderEmail, name: senderName },
        to: [{ email: recipient.trim() }],
        subject: subject.trim(),
        textContent: plainMessage,
        htmlContent: htmlMessage,
        attachment: [{ name: filename, content: base64FromBytes(bytes) }],
      }),
    });
  } catch {
    return jsonResponse(502, { error: "The invoice could not be sent. Please try again." });
  }
  if (brevoResponse.status !== 201) {
    return jsonResponse(502, {
      error: "The email service did not accept the invoice. Please try again.",
    });
  }

  let messageId = "";
  try {
    const result: unknown = await brevoResponse.json();
    if (
      result &&
      typeof result === "object" &&
      "messageId" in result &&
      typeof result.messageId === "string"
    ) {
      messageId = result.messageId;
    }
  } catch {
    // Brevo accepted the request; the message ID is optional for the UI.
  }
  return jsonResponse(200, {
    success: "Invoice sent successfully.",
    ...(messageId ? { messageId } : {}),
  });
}
