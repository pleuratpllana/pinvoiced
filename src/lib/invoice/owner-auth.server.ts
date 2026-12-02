import { createClient } from "@supabase/supabase-js";

type OwnerAuthorization =
  | { authorized: true; userId: string }
  | { authorized: false; response: Response };

function jsonResponse(status: number, error: string) {
  return Response.json({ error }, { status });
}

/** Verifies the bearer token and limits privileged invoice services to the owner. */
export async function authorizeInvoiceOwner(request: Request): Promise<OwnerAuthorization> {
  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
  const supabaseUrl = process.env["SUPABASE_URL"];
  const supabaseKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!token || token.split(".").length !== 3 || !supabaseUrl || !supabaseKey) {
    return { authorized: false, response: jsonResponse(401, "Sign in to use this service.") };
  }

  const authClient = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const claimsResult = await authClient.auth.getClaims(token).catch(() => null);
  if (!claimsResult) {
    return {
      authorized: false,
      response: jsonResponse(503, "Authentication is temporarily unavailable."),
    };
  }

  const userId = claimsResult.data?.claims?.sub;
  if (claimsResult.error || typeof userId !== "string" || !userId) {
    return {
      authorized: false,
      response: jsonResponse(401, "Your session has expired. Sign in and try again."),
    };
  }
  // Configure this server-only with the owner's Supabase Auth user ID.
  const ownerUserId = process.env["INVOICE_OWNER_USER_ID"];
  if (!ownerUserId) {
    return {
      authorized: false,
      response: jsonResponse(503, "Owner authorization is not configured."),
    };
  }
  if (userId !== ownerUserId) {
    return { authorized: false, response: jsonResponse(403, "This account is not authorized to use this service.") };
  }

  return { authorized: true, userId };
}
