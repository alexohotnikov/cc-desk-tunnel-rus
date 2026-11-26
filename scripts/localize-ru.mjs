import ts from 'typescript';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const directory = join(root, 'localization');
mkdirSync(directory, { recursive: true });
const han = /\p{Script=Han}/u;
const files = [];
for (const folder of ['apps/desktop/src', 'apps/desktop/electron']) {
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (entry.isFile() && /\.(?:tsx?|[cm]js)$/.test(entry.name))
      files.push(relative(root, join(entry.parentPath, entry.name)));
  }
}
const entries = new Map();
const mode = process.argv[2] ?? 'extract';
if (
  mode === 'apply' &&
  execFileSync('git', ['status', '--porcelain', '--', 'apps/desktop'], { encoding: 'utf8' }).trim()
)
  throw new Error(
    'Apply drafts only to a clean upstream checkout; preserve the reviewed Russian edits.',
  );
const dictionary =
  mode === 'apply' ? JSON.parse(readFileSync(join(directory, 'ru.json'), 'utf8')) : {};
const records = [];
function normalizedJsx(text) {
  const lines = text.split(/\r\n|\n|\r/);
  const last = lines.findLastIndex((line) => /\S/.test(line));
  return lines
    .map((line, i) => {
      let value = line.replaceAll('\t', ' ');
      if (i !== 0) value = value.replace(/^ +/, '');
      if (i !== lines.length - 1) value = value.replace(/ +$/, '');
      return value ? value + (i !== last ? ' ' : '') : '';
    })
    .join('');
}
function register(value, file, node, source) {
  if (!han.test(value)) return;
  const reference = `${file}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`;
  if (!entries.has(value)) entries.set(value, []);
  entries.get(value).push(reference);
}
function translate(value) {
  if (!han.test(value)) return value;
  if (typeof dictionary[value] !== 'string' || !dictionary[value].trim())
    throw new Error(`Missing Russian translation: ${value}`);
  let result = dictionary[value];
  if (/^\s/.test(value) && !/^\s/.test(result)) result = value.match(/^\s+/)[0] + result;
  if (/\s$/.test(value) && !/\s$/.test(result)) result += value.match(/\s+$/)[0];
  return result;
}
const escapedTemplate = (text) =>
  text.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${');
for (const file of files) {
  const text = execFileSync('git', ['show', `v0.3.20:${file}`], { encoding: 'utf8' });
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const edits = [];
  function visit(node, target = edits) {
    if (ts.isTemplateExpression(node)) {
      const pattern =
        node.head.text +
        node.templateSpans.map((span, i) => `__CCDT_EXPR_${i}__${span.literal.text}`).join('');
      register(pattern, file, node, source);
      if (han.test(pattern)) {
        if (mode === 'apply') {
          const expressions = node.templateSpans.map((span) => {
            const nested = [];
            visit(span.expression, nested);
            let expression = text.slice(span.expression.getStart(source), span.expression.end);
            for (const edit of nested.sort((a, b) => b.start - a.start)) {
              const offset = span.expression.getStart(source);
              expression =
                expression.slice(0, edit.start - offset) +
                edit.value +
                expression.slice(edit.end - offset);
            }
            return expression;
          });
          const translated = translate(pattern);
          const markers = [...translated.matchAll(/__CCDT_EXPR_(\d+)__/g)].map((match) =>
            Number(match[1]),
          );
          if (
            markers.length !== expressions.length ||
            expressions.some((_, i) => !markers.includes(i))
          )
            throw new Error(`Template placeholders changed: ${file}: ${pattern}`);
          let rendered = '`';
          const pieces = translated.split(/(__CCDT_EXPR_\d+__)/);
          for (const piece of pieces) {
            const marker = /^__CCDT_EXPR_(\d+)__$/.exec(piece);
            rendered += marker
              ? '${' + expressions[Number(marker[1])] + '}'
              : escapedTemplate(piece);
          }
          target.push({ start: node.getStart(source), end: node.end, value: rendered + '`' });
        } else {
          for (const span of node.templateSpans) visit(span.expression, target);
        }
        return;
      }
    }
    if (ts.isJsxText(node)) {
      const value = normalizedJsx(node.text);
      register(value, file, node, source);
      if (mode === 'apply' && han.test(value))
        target.push({
          start: node.pos,
          end: node.end,
          value: '{' + JSON.stringify(translate(value)) + '}',
        });
      return;
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      // This is an old on-disk connection name checked during migration, not a label to display.
      if (
        file.endsWith('connections.cjs') &&
        node.text === '主连接' &&
        ts.isBinaryExpression(node.parent)
      )
        return;
      register(node.text, file, node, source);
      if (mode === 'apply' && han.test(node.text)) {
        let value = JSON.stringify(translate(node.text));
        if (ts.isJsxAttribute(node.parent)) value = '{' + value + '}';
        target.push({ start: node.getStart(source), end: node.end, value });
      }
      return;
    }
    ts.forEachChild(node, (child) => visit(child, target));
  }
  visit(source);
  if (mode === 'apply') {
    let changed = text;
    for (const edit of edits.sort((a, b) => b.start - a.start))
      changed = changed.slice(0, edit.start) + edit.value + changed.slice(edit.end);
    changed = changed.replaceAll("'zh-CN'", "'ru-RU'");
    const parsed = ts.createSourceFile(file, changed, ts.ScriptTarget.Latest, true);
    if (parsed.parseDiagnostics.length) throw new Error(`Invalid translated syntax: ${file}`);
    writeFileSync(file, changed);
    if (edits.length) records.push({ file, count: edits.length });
  }
}
if (mode === 'extract') {
  writeFileSync(
    join(directory, 'source.json'),
    JSON.stringify(Object.fromEntries(entries), null, 2) + '\n',
  );
  console.log(`Extracted ${entries.size} unique text entries from ${files.length} files.`);
} else {
  const html = 'apps/desktop/index.html';
  writeFileSync(html, readFileSync(html, 'utf8').replace('lang="zh-CN"', 'lang="ru-RU"'));
  console.log(
    `Translated ${records.reduce((sum, item) => sum + item.count, 0)} text nodes in ${records.length} files.`,
  );
}
