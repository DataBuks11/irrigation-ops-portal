import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const CLOUD_NOT_CONFIGURED_MESSAGE =
  "Cloud Storage connection settings are not configured for this environment yet. Please add your project connection settings to sync live records.";

function getServerKey(): string {
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ""
  ).trim();
  if (serviceKey && !serviceKey.includes("your-secret-key")) {
    return serviceKey;
  }
  return (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
}

export function isCloudStorageConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const key = getServerKey() || (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "");
  if (!url || !key) return false;
  if (url.includes("your-project-id") || key.includes("your-anon-key")) return false;
  return url.startsWith("http://") || url.startsWith("https://");
}

export function getSupabaseServerClient(): SupabaseClient | null {
  if (!isCloudStorageConfigured()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim();
  const key = getServerKey();
  if (!key) return null;

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

let browserClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !anonKey) return null;
  if (url.includes("your-project-id") || anonKey.includes("your-anon-key")) return null;
  if (!url.startsWith("http://") && !url.startsWith("https://")) return null;

  if (browserClient) return browserClient;
  browserClient = createClient(url, anonKey);
  return browserClient;
}

export function toFriendlyCloudError(err?: { message?: string } | unknown): string {
  const raw =
    typeof err === "object" && err !== null && "message" in err
      ? String((err as { message?: unknown }).message ?? "")
      : "";

  const lower = raw.toLowerCase();
  if (lower.includes("fetch failed") || lower.includes("network") || lower.includes("enotfound")) {
    return "Unable to reach Cloud Storage right now. Please check your connection and try again.";
  }
  if (lower.includes("row-level security") || lower.includes("permission")) {
    return "Cloud Storage access rule blocked this action. Please review access permissions.";
  }
  return "Cloud Storage could not complete this action right now. Please try again.";
}
