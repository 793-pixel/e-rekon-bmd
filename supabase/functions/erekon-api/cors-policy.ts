const SHARED_PREVIEW_CDN_ORIGIN = "https://raw.githack.com";

export function isAllowedOrigin(
  origin: string | null,
  appOrigin: string,
  previewOrigin: string,
): boolean {
  if (!origin || origin === SHARED_PREVIEW_CDN_ORIGIN) return false;
  return origin === previewOrigin || (!!appOrigin && origin === appOrigin);
}
