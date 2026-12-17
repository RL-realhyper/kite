import { globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { readTemplate } from '../../chromium-ui/src/lib/i18n-text.ts';
import { needsTranslation } from './languages.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'chromium-ui');
const TRANSLATORS = new Set(['t', 'say', 'phrase', 'texts']);
const PROPERTIES = new Set(['label', 'description', 'title', 'note', 'body', 'text', 'button', 'hint', 'placeholder', 'heading', 'summary', 'message', 'confirm', 'empty', 'name', 'sub']);
const MESSAGES = new Set(['toast', 'problem']);
export const NOT_SHIPPED = /[\\/](?:browser[\\/](?!file-preview|scratchpad-view)|downloads[\\/]|extensions[\\/])/;

export const escapeText = (text) => text.replace(/&(?![a-z#0-9]+;)/gi, '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
export const unescapeText = (text) => text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', '’').replaceAll('&nbsp;', ' ').replaceAll('&amp;', '&');

const looksLikeWords = (text) => needsTranslation(text) && /^(?:\p{Lu}|.*\s)/u.test(text) && !/[<>]|^https?:|^--|^[MmLlHhVvCcZz\d\s.,-]+$/.test(text);

export function stringsIn(source, name = 'file.ts') {
  const found = new Set();
  const add = (text) => { const clean = text.trim().replace(/\s+/g, ' '); if (looksLikeWords(clean) || /\{\d\}/.test(clean)) found.add(clean); };
  const literals = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) add(node.text);
    else if (!ts.isTaggedTemplateExpression(node) && !ts.isCallExpression(node)) ts.forEachChild(node, literals);
  };
  const visit = (node) => {
    if (ts.isTaggedTemplateExpression(node) && ts.isIdentifier(node.tag) && node.tag.text === 'html') {
      const template = node.template;
      const parts = ts.isNoSubstitutionTemplateLiteral(template) ? [template.text] : [template.head.text, ...template.templateSpans.map((span) => span.literal.text)];
      const { spots } = readTemplate(parts, (text) => { if (needsTranslation(text)) found.add(text); return text; });
      if (!ts.isNoSubstitutionTemplateLiteral(template)) template.templateSpans.forEach((span, index) => { if (spots[index] !== 'other') literals(span.expression); });
    }
    if (ts.isPropertyAssignment(node) && PROPERTIES.has(node.name.getText().replace(/['"]/g, ''))) literals(node.initializer);
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && TRANSLATORS.has(node.expression.text) && node.arguments[0]) literals(node.arguments[0]);
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'o') node.arguments.slice(1).forEach(literals);
    if (ts.isCallExpression(node) && ((ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'notify') || (ts.isIdentifier(node.expression) && node.expression.text === 'confirm'))) node.arguments.forEach(literals);
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(node.left) && MESSAGES.has(node.left.name.text)) literals(node.right);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true));
  return found;
}

export function uiStrings(root = ROOT) {
  const found = new Set();
  for (const file of globSync('src/**/*.ts', { cwd: root })) {
    if (NOT_SHIPPED.test(`/${file}`)) continue;
    for (const text of stringsIn(readFileSync(join(root, file), 'utf8'), file)) found.add(text);
  }
  for (const file of globSync('*.html', { cwd: root })) {
    const title = /<title>([^<]+)<\/title>/.exec(readFileSync(join(root, file), 'utf8'))?.[1];
    if (title && needsTranslation(title)) found.add(title);
  }
  return [...found].sort();
}
