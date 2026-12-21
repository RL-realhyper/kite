import type { DownloadItem } from './bridge';
import { SpeedMeter } from './format';

const ICONS: Record<string, string> = {
  pdf: 'reader', doc: 'reader', docx: 'reader', txt: 'reader', csv: 'reader', xlsx: 'reader', epub: 'reader',
  zip: 'layers', rar: 'layers', '7z': 'layers', gz: 'layers', xz: 'layers',
  png: 'camera', jpg: 'camera', jpeg: 'camera', webp: 'camera', gif: 'camera', svg: 'camera',
  mp4: 'pip', mkv: 'pip', webm: 'pip', mov: 'pip', mp3: 'volume', flac: 'volume', wav: 'volume', ogg: 'volume',
  exe: 'window', msi: 'window', dmg: 'window', deb: 'window', rpm: 'window', appimage: 'window', html: 'globe', json: 'code',
};

export const isActive = (item: DownloadItem): boolean => item.state === 'in_progress' || item.state === 'paused';

export function iconOf(item: DownloadItem): string {
  if (item.state === 'blocked' || item.state === 'failed') return 'warning';
  return ICONS[item.fileName.split('.').pop()?.toLowerCase() ?? ''] ?? 'file';
}

export const percentOf = (item: DownloadItem): number => (item.totalBytes > 0 ? Math.min(100, (item.receivedBytes / item.totalBytes) * 100) : 0);

export function progressOf(items: DownloadItem[]): number {
  const active = items.filter((item) => isActive(item) && item.totalBytes > 0);
  const total = active.reduce((sum, item) => sum + item.totalBytes, 0);
  return total ? active.reduce((sum, item) => sum + item.receivedBytes, 0) / total : 0;
}

export function newestFirst(items: DownloadItem[]): DownloadItem[] {
  return [...items].sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || b.startTime - a.startTime);
}

export class DownloadSpeeds {
  private meters = new Map<string, SpeedMeter>();
  private speeds = new Map<string, number>();

  update(items: DownloadItem[]): void {
    const running = new Set(items.filter((item) => item.state === 'in_progress').map((item) => item.id));
    for (const id of this.meters.keys()) if (!running.has(id)) { this.meters.delete(id); this.speeds.delete(id); }
    for (const item of items) {
      if (!running.has(item.id)) continue;
      const meter = this.meters.get(item.id) ?? new SpeedMeter();
      this.meters.set(item.id, meter);
      const speed = item.bytesPerSecond || meter.push(item.receivedBytes);
      const before = this.speeds.get(item.id);
      this.speeds.set(item.id, before === undefined ? speed : before * 0.7 + speed * 0.3);
    }
  }

  of(item: DownloadItem): number { return this.speeds.get(item.id) ?? 0; }

  total(): number { return [...this.speeds.values()].reduce((sum, speed) => sum + speed, 0); }
}

export function secondsLeft(items: DownloadItem[], speed: number): number {
  const known = items.filter((item) => item.state === 'in_progress' && item.totalBytes > 0);
  return known.length && speed > 0 ? known.reduce((sum, item) => sum + item.totalBytes - item.receivedBytes, 0) / speed : Number.NaN;
}
