// Supabase-hosted Edge Functions are served through Supabase's Cloudflare ingress.
// Trust only CF-Connecting-IP; never accept caller-controlled X-Forwarded-For.
function validIpAddress(value: string): boolean {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) {
    return value.split(".").every((part) => Number(part) >= 0 && Number(part) <= 255);
  }
  if (!value.includes(":")) return false;
  try {
    return new URL("http://[" + value + "]/").hostname.length > 2;
  } catch {
    return false;
  }
}

export function trustedClientIp(headers: Headers): string {
  const value = headers.get("cf-connecting-ip");
  if (!value) return "";
  const ip = value.trim();
  if (!ip || ip.length > 64 || /[\s,]/.test(ip) || !validIpAddress(ip)) return "";
  return ip;
}
