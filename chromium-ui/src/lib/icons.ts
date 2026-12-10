const files = import.meta.glob('../../../assets/icons/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const icons: Record<string, string> = {};
for (const [path, svg] of Object.entries(files)) {
  const name = path.split('/').pop()!.replace('.svg', '');
  if (name !== 'sprite') icons[name] = svg.replace(/width="24" height="24"/, 'width="100%" height="100%" aria-hidden="true" focusable="false"');
}

export function iconSvg(name: string): string {
  return icons[name] ?? icons['info'] ?? '';
}
