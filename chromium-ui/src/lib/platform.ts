export type Platform = 'win' | 'mac' | 'linux' | 'android';

export function currentPlatform(): Platform {
  const ua = navigator.userAgent;
  if (ua.includes('Android')) return 'android';
  if (ua.includes('Windows')) return 'win';
  if (ua.includes('Mac')) return 'mac';
  return 'linux';
}
