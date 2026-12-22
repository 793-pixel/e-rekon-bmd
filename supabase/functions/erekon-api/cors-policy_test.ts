import { isAllowedOrigin } from "./cors-policy.ts";

Deno.test("preview page on the project origin may call the API", () => {
  if (!isAllowedOrigin("https://cdctygruztogbklmjtne.supabase.co", "", "https://cdctygruztogbklmjtne.supabase.co")) {
    throw new Error("project preview origin should be allowed");
  }
});
Deno.test("a configured dedicated app origin may call the API", () => {
  if (!isAllowedOrigin("https://bmd.example.go.id", "https://bmd.example.go.id", "https://cdctygruztogbklmjtne.supabase.co")) {
    throw new Error("configured app origin should be allowed");
  }
});
Deno.test("shared raw.githack origin is always rejected", () => {
  if (isAllowedOrigin("https://raw.githack.com", "https://raw.githack.com", "https://cdctygruztogbklmjtne.supabase.co")) {
    throw new Error("shared CDN origin must not be allowed even if configured");
  }
});
Deno.test("unrelated origins are rejected", () => {
  if (isAllowedOrigin("https://attacker.example", "https://bmd.example.go.id", "https://cdctygruztogbklmjtne.supabase.co")) {
    throw new Error("unrelated origin must be rejected");
  }
});
Deno.test("missing origins are rejected", () => {
  if (isAllowedOrigin(null, "https://bmd.example.go.id", "https://cdctygruztogbklmjtne.supabase.co")) {
    throw new Error("missing origin must be rejected");
  }
});
