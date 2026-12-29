import QRCode from 'qrcode';

const qrCache = new Map<string, string>();

export async function generateQrDataUrl(text: string, width = 480): Promise<string> {
  const key = `${width}:${text}`;
  const cached = qrCache.get(key);
  if (cached) return cached;
  const dataUrl = await QRCode.toDataURL(text, {
    width,
    margin: 4,
    errorCorrectionLevel: 'L',
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });
  if (qrCache.size > 600) {
    const firstKey = qrCache.keys().next().value;
    if (firstKey) qrCache.delete(firstKey);
  }
  qrCache.set(key, dataUrl);
  return dataUrl;
}

export function buildVerifyReportUrl(code: string, lang: 'sw' | 'en' = 'sw'): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const base = `${origin}/api/r/${encodeURIComponent(code)}`;
  return lang === 'en' ? `${base}?lang=en` : base;
}
