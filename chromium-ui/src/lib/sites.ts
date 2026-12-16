export function siteName(input: string): string {
  const text = input.trim().toLowerCase();
  if (!text) return '';
  try {
    const { hostname } = new URL(/^[a-z]+:\/\//.test(text) ? text : `https://${text}`);
    const host = hostname.replace(/^www\./, '');
    return host.includes('.') && host.length <= 253 ? host : '';
  } catch {
    return '';
  }
}
