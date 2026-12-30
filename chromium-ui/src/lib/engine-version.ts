import pinned from '../../../CHROMIUM_VERSION?raw';

interface Brand { brand: string; version: string }
interface AgentData { getHighEntropyValues(hints: string[]): Promise<{ fullVersionList?: Brand[] }> }

export const pinnedEngine = pinned.trim();

export async function engineVersion(): Promise<string> {
  const agent = (navigator as Navigator & { userAgentData?: AgentData }).userAgentData;
  const brands = await agent?.getHighEntropyValues(['fullVersionList']).then(({ fullVersionList }) => fullVersionList, () => undefined);
  const real = brands?.find(({ brand }) => brand === 'Chromium')?.version;
  return real && !real.endsWith('.0.0.0') ? real : pinnedEngine;
}
