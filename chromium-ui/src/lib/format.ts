const KB = 1024;
const MB = KB * 1024;
const GB = MB * 1024;

export function formatBytes(bytes: number): string {
  if (bytes >= GB) return `${(bytes / GB).toFixed(2)} GB`;
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`;
  if (bytes >= KB) return `${Math.round(bytes / KB)} KB`;
  return `${bytes} B`;
}

export function formatSpeed(bytesPerSecond: number): string {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return '0.0 MB/s';
  const mbps = bytesPerSecond / MB;
  if (mbps >= 100) return `${Math.round(mbps)} MB/s`;
  if (mbps >= 0.1) return `${mbps.toFixed(1)} MB/s`;
  return `${Math.max(1, Math.round(bytesPerSecond / KB))} KB/s`;
}

export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '';
  if (seconds < 1) return 'less than a second left';
  if (seconds < 60) return `${Math.ceil(seconds)} s left`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ${Math.ceil(seconds % 60)} s left`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${minutes % 60} min left`;
}

export class SpeedMeter {
  private samples: Array<{ time: number; bytes: number }> = [];

  constructor(private readonly windowMs = 3000) {}

  push(bytes: number, time = performance.now()): number {
    this.samples.push({ time, bytes });
    while (this.samples.length > 2 && time - this.samples[0].time > this.windowMs) this.samples.shift();
    return this.rate();
  }

  rate(): number {
    if (this.samples.length < 2) return 0;
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    const seconds = (last.time - first.time) / 1000;
    return seconds > 0 ? (last.bytes - first.bytes) / seconds : 0;
  }

  reset(): void {
    this.samples = [];
  }
}

export function dayLabel(timestamp: number, now = Date.now()): string {
  const day = (t: number) => new Date(t).toDateString();
  if (day(timestamp) === day(now)) return 'Today';
  if (day(timestamp) === day(now - 86_400_000)) return 'Yesterday';
  return new Date(timestamp).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}
