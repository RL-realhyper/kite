#!/usr/bin/env node
import { readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import ts from 'typescript';

const SCRIPT_KINDS = { '.js': ts.ScriptKind.JS, '.mjs': ts.ScriptKind.JS, '.cjs': ts.ScriptKind.JS, '.ts': ts.ScriptKind.TS, '.mts': ts.ScriptKind.TS, '.tsx': ts.ScriptKind.TSX, '.jsx': ts.ScriptKind.JSX };
const HASH_FILES = new Set(['.yml', '.yaml', '.sh', '.gitignore', '.gitattributes']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist-webui', 'dist']);

function collapseBlankLines(text) {
  return text.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '');
}

export function stripScript(text, fileName = 'file.ts') {
  const kind = SCRIPT_KINDS[extname(fileName)] ?? ts.ScriptKind.TS;
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind);
  const shebangEnd = text.startsWith('#!') ? text.indexOf('\n') + 1 : 0;
  const ranges = new Map();
  const collect = (list) => {
    for (const range of list ?? []) if (range.pos >= shebangEnd) ranges.set(range.pos, range.end);
  };
  const visit = (node) => {
    collect(ts.getLeadingCommentRanges(text, node.getFullStart()));
    collect(ts.getTrailingCommentRanges(text, node.getEnd()));
    for (const child of node.getChildren(source)) visit(child);
  };
  visit(source);
  let out = text;
  for (const [pos, end] of [...ranges.entries()].sort((a, b) => b[0] - a[0])) {
    const lineStart = out.lastIndexOf('\n', pos - 1) + 1;
    const lineEndIndex = out.indexOf('\n', end);
    const lineEnd = lineEndIndex === -1 ? out.length : lineEndIndex;
    const before = out.slice(lineStart, pos);
    const after = out.slice(end, lineEnd);
    if (!before.trim() && !after.trim()) out = out.slice(0, lineStart) + out.slice(lineEndIndex === -1 ? lineEnd : lineEnd + 1);
    else out = out.slice(0, pos).replace(/[ \t]+$/, '') + out.slice(end);
  }
  const shebang = out.slice(0, shebangEnd);
  return shebang + collapseBlankLines(out.slice(shebangEnd));
}

export function stripHash(text) {
  const lines = text.split('\n');
  const kept = lines.filter((line, index) => !(line.trimStart().startsWith('#') && !(index === 0 && line.startsWith('#!'))));
  return collapseBlankLines(kept.map((line) => (/["']/.test(line) ? line : line.replace(/\s+#\s.*$/, ''))).join('\n'));
}

export function stripMarkup(text) {
  return collapseBlankLines(text.replace(/<!--[\s\S]*?-->\s*/g, ''));
}

function stripFile(path) {
  const ext = extname(path);
  const name = basename(path);
  const text = readFileSync(path, 'utf8');
  let next = text;
  if (SCRIPT_KINDS[ext] !== undefined) next = stripScript(text, path);
  else if (HASH_FILES.has(ext) || HASH_FILES.has(name) || (!ext && text.startsWith('#!/bin/sh'))) next = stripHash(text);
  else if (ext === '.svg' || ext === '.html' || ext === '.xml') next = stripMarkup(text);
  else if (ext === '.css') next = collapseBlankLines(text.replace(/\/\*[\s\S]*?\*\/\s*/g, ''));
  if (next !== text) writeFileSync(path, next);
  return next !== text;
}

function walk(path, out = []) {
  if (statSync(path).isDirectory()) {
    if (SKIP_DIRS.has(basename(path))) return out;
    for (const entry of readdirSync(path)) walk(join(path, entry), out);
  } else out.push(path);
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('strip-comments.mjs')) {
  const targets = process.argv.slice(2);
  let changed = 0;
  for (const target of targets) for (const file of walk(target)) if (stripFile(file)) { changed++; console.log(`stripped ${file}`); }
  console.log(`${changed} file(s) changed`);
}
