import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { readTemplate } from '../../chromium-ui/src/lib/i18n-text.ts';
import { needsTranslation } from './languages.mjs';
import { NOT_SHIPPED, ROOT } from './ui.mjs';

const tail = (text) => text.slice(Math.max(text.lastIndexOf('>'), -1) + 1);
const head = (text) => text.split('<')[0];

export function splitSentences(source, name = 'file.ts') {
  const found = [];
  const visit = (node) => {
    if (ts.isTaggedTemplateExpression(node) && ts.isIdentifier(node.tag) && node.tag.text === 'html' && !ts.isNoSubstitutionTemplateLiteral(node.template)) {
      const { head: first, templateSpans } = node.template;
      const parts = [first.text, ...templateSpans.map((span) => span.literal.text)];
      const { spots } = readTemplate(parts, (text) => text);
      templateSpans.forEach((span, index) => {
        if (spots[index] !== 'text') return;
        const before = tail(parts[index]);
        const after = head(parts[index + 1]);
        if (needsTranslation(before) || needsTranslation(after)) found.push(`${before.trim()} {${span.expression.getText().slice(0, 60)}} ${after.trim()}`);
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true));
  return found;
}

export const allSplitSentences = () => globSync('src/**/*.ts', { cwd: ROOT }).filter((file) => !NOT_SHIPPED.test(`/${file}`)).flatMap((file) => splitSentences(readFileSync(join(ROOT, file), 'utf8'), file).map((text) => `${file}: ${text}`));
