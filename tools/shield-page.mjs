import { domainToASCII } from 'node:url';

const HOST = /^[a-z0-9_.-]+(\.\*)?$/;
const UNSUPPORTED = /:-abp-(?!has\()|:(?:has-text|xpath|matches-css|matches-css-before|matches-css-after|matches-attr|matches-path|matches-media|upward|remove|style|others|watch-attr|min-text-length|contains|nth-ancestor)\(/;
const TEXT_RULE = /^(.+?):(?:has-text|-abp-contains)\((.+)\)$/;
const STYLE_RULE = /^(.+?)\s*\{([^{}]+)\}$/;
const SIMPLE = /^[#.][a-zA-Z_][\w-]*$|^[#.]-?[a-zA-Z_][\w-]*$/;

const hostName = (raw) => {
  const text = raw.trim().toLowerCase();
  const entity = text.endsWith('.*');
  const ascii = domainToASCII(entity ? text.slice(0, -2) : text);
  const name = entity ? `${ascii}.*` : ascii;
  return ascii && HOST.test(name) ? name : '';
};

export function parsePageRule(line) {
  const found = /^([^#\s]*?)(#@?[?]?#)(.+)$/.exec(line.trim());
  if (!found || line.startsWith('!')) return null;
  const [, domains, mark, raw] = found;
  const rule = { exception: mark.includes('@'), hosts: [], not: [], kind: 'hide', value: raw.trim().replaceAll(':-abp-has(', ':has(') };
  for (const part of domains.split(',').filter(Boolean)) {
    const negated = part.startsWith('~');
    const name = hostName(negated ? part.slice(1) : part);
    if (!name) return null;
    (negated ? rule.not : rule.hosts).push(name);
  }
  if (/[\t\n]|\/\*|<\//.test(rule.value) || rule.value.startsWith('+js(') || rule.value.startsWith('^')) return null;
  const text = TEXT_RULE.exec(rule.value);
  if (text && !UNSUPPORTED.test(text[1])) return rule.hosts.length && !rule.exception ? { ...rule, kind: 'text', value: [text[1], text[2]] } : null;
  if (UNSUPPORTED.test(rule.value)) return null;
  const style = STYLE_RULE.exec(rule.value);
  if (style) {
    if (!rule.hosts.length || rule.exception || /remove\s*:|url\(|@|expression|\\/i.test(style[2])) return null;
    const body = style[2].split(';').map((item) => item.trim()).filter(Boolean).map((item) => (/!important$/i.test(item) ? item : `${item}!important`)).join(';');
    return { ...rule, kind: 'style', value: `${style[1].trim()}{${body}}` };
  }
  return /[{}]/.test(rule.value.replace(/"[^"]*"|'[^']*'|\\./g, '')) ? null : rule;
}

function hidingExceptions(line) {
  const found = /^@@(\|\|)?([a-z0-9.*-]+)\^?\$(.+)$/i.exec(line.trim());
  if (!found) return [];
  const options = found[3].split(',');
  const kinds = [];
  if (options.some((item) => item === 'generichide' || item === 'ghide')) kinds.push('g');
  if (options.some((item) => item === 'elemhide' || item === 'ehide')) kinds.push('n');
  const listed = options.find((item) => item.startsWith('domain='));
  const hosts = listed ? listed.slice(7).split('|').filter((item) => !item.startsWith('~')) : [found[2]];
  return kinds.flatMap((kind) => hosts.map((host) => [hostName(host), kind, ''])).filter(([host]) => host);
}

export function convertPage(texts, own = {}) {
  const generic = new Set();
  const lines = new Set();
  const textRules = new Map();
  let skipped = 0;
  const add = (host, kind, value) => lines.add(`${host}\t${kind}\t${value}`);
  for (const text of texts) {
    for (const line of text.split('\n')) {
      if (/^@@.*\$.*(?:hide)/.test(line)) { for (const item of hidingExceptions(line)) add(...item); continue; }
      if (line.startsWith('!') || !/#@?[?$%]?#/.test(line) || line.startsWith('@@') || line.startsWith('||')) continue;
      const rule = parsePageRule(line);
      if (!rule) { skipped++; continue; }
      if (rule.kind === 'text') {
        for (const host of rule.hosts) textRules.set(host, [...(textRules.get(host) ?? []), rule.value]);
      } else if (rule.kind === 'style') {
        for (const host of rule.hosts) add(host, 'c', rule.value);
      } else if (rule.exception) {
        if (rule.hosts.length) for (const host of rule.hosts) add(host, 'u', rule.value);
        else generic.delete(rule.value);
      } else {
        if (rule.hosts.length) for (const host of rule.hosts) add(host, 'h', rule.value);
        else generic.add(rule.value);
        for (const host of rule.not) add(host, 'u', rule.value);
      }
    }
  }
  for (const [host, rules] of textRules) add(host, 't', JSON.stringify(['hideText', { rules }]));
  for (const { hosts, tasks = [], hide = [] } of Object.values(own)) {
    for (const host of hosts) {
      for (const task of tasks) add(host, 't', JSON.stringify(task));
      for (const selector of hide) add(host, 'h', selector);
    }
  }
  const all = [...generic];
  const simple = all.filter((item) => SIMPLE.test(item)).sort();
  const complex = all.filter((item) => !SIMPLE.test(item)).sort();
  const host = (line) => line.slice(0, line.indexOf('\t'));
  const sites = [...lines].sort((a, b) => (host(a) < host(b) ? -1 : host(a) > host(b) ? 1 : a < b ? -1 : 1));
  return { generic: `${simple.join('\n')}\n\n${complex.join('\n')}\n`, sites: `${sites.join('\n')}\n`, counts: { generic: all.length, sites: sites.length, skipped } };
}
