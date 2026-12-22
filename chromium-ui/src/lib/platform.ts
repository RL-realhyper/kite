export type Platform = 'win' | 'mac' | 'linux';

export function currentPlatform(): Platform {
  const ua = navigator.userAgent;
  if (ua.includes('Windows')) return 'win';
  if (ua.includes('Mac')) return 'mac';
  return 'linux';
}
