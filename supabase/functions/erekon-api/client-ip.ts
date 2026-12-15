// Supabase-hosted Edge Functions are served through Supabase's Cloudflare ingress.
// Trust only CF-Connecting-IP; never accept caller-controlled X-Forwarded-For.
export function trustedClientIp(headers: Headers): string {
  const value = headers.get("cf-connecting-ip");
  if (!value) return "";
  const ip = value.trim();
  if (!ip || ip.length > 64 || /[\s,]/.test(ip)) return "";
  return ip;
}
