export type ReleaseChannel = 'stable' | 'beta' | 'nightly';

interface Parsed {
  core: number[];
  pre: string[];
}

function parse(version: string): Parsed | null {
  const match = /^v?(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/.exec(version.trim());
  if (!match) return null;
  return { core: match[1].split('.').map(Number), pre: match[2] ? match[2].split('.') : [] };
}

function compareIdentifier(a: string, b: string): number {
  const na = /^\d+$/.test(a);
  const nb = /^\d+$/.test(b);
  if (na && nb) return Math.sign(Number(a) - Number(b));
  if (na) return -1;
  if (nb) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareVersions(a: string, b: string): number {
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return 0;
  const length = Math.max(pa.core.length, pb.core.length);
  for (let i = 0; i < length; i++) {
    const diff = (pa.core[i] ?? 0) - (pb.core[i] ?? 0);
    if (diff) return Math.sign(diff);
  }
  if (!pa.pre.length || !pb.pre.length) return pa.pre.length ? -1 : pb.pre.length ? 1 : 0;
  const count = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < count; i++) {
    if (pa.pre[i] === undefined) return -1;
    if (pb.pre[i] === undefined) return 1;
    const diff = compareIdentifier(pa.pre[i], pb.pre[i]);
    if (diff) return diff;
  }
  return 0;
}

export function channelOf(version: string): ReleaseChannel {
  const pre = parse(version)?.pre[0] ?? '';
  if (pre === 'nightly') return 'nightly';
  if (pre) return 'beta';
  return 'stable';
}

const ACCEPTS: Record<ReleaseChannel, ReleaseChannel[]> = {
  stable: ['stable'],
  beta: ['stable', 'beta'],
  nightly: ['nightly'],
};

export function isNewerFor(channel: ReleaseChannel, current: string, offered: string | null | undefined): boolean {
  if (!offered) return false;
  if (!ACCEPTS[channel].includes(channelOf(offered))) return false;
  return compareVersions(offered, current) > 0;
}
