// Every button a screen reader can reach says what it does, on web and app (23 Dec sweep: none found missing).
// A button whose only child is an icon reads as "button" with nothing after it on VoiceOver and TalkBack, so it needs
// a label: accessibilityLabel in the app, aria-label (or visible text, alt text or sr-only text) on the website.
// The files are parsed with TypeScript itself, so arrow functions and nested elements can't fool the check.
// A spread of props ({...rest}) is trusted to pass a label on; accessible={false} marks an area hidden on purpose.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const repo = new URL('../../', import.meta.url).pathname;

function tsxFiles(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== 'node_modules') tsxFiles(p, out); } else if (p.endsWith('.tsx')) out.push(p);
  }
  return out;
}

const attrNames = (o: ts.JsxOpeningLikeElement) =>
  o.attributes.properties.map((p) => (ts.isJsxSpreadAttribute(p) ? '...' : p.name.getText()));
const attrText = (o: ts.JsxOpeningLikeElement, name: string) =>
  o.attributes.properties.find((p) => !ts.isJsxSpreadAttribute(p) && p.name.getText() === name)?.getText() ?? '';

type Rule = { tags: Set<string>; labels: string[]; hasText: (n: ts.Node) => boolean };

const APP: Rule = {
  tags: new Set(['Press', 'Pressable', 'TouchableOpacity', 'TouchableHighlight']),
  labels: ['accessibilityLabel', '...'],
  hasText: (n) => (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n))
    && /(^|\.)\w*Text$/.test((ts.isJsxElement(n) ? n.openingElement : n).tagName.getText()),
};

const WEB: Rule = {
  tags: new Set(['button', 'a', 'Link']),
  labels: ['aria-label', 'aria-labelledby', 'title', '...'],
  hasText: (n) => {
    if (ts.isJsxText(n)) return n.getText().trim() !== '';
    if (ts.isJsxExpression(n)) return !!n.expression && !ts.isJsxElement(n.expression) && !ts.isJsxSelfClosingElement(n.expression);
    if (ts.isJsxSelfClosingElement(n)) return /^(img|Image)$/.test(n.tagName.getText()) && attrNames(n).includes('alt');
    if (ts.isJsxElement(n)) return /sr-only|visually-hidden/.test(attrText(n.openingElement, 'className'));
    return false;
  },
};

function unlabelled(dir: string, rule: Rule): string[] {
  const found: string[] = [];
  for (const file of tsxFiles(join(repo, dir))) {
    const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const report = (n: ts.Node) => {
      const { line } = sf.getLineAndCharacterOfPosition(n.getStart());
      found.push(`${relative(repo, file)}:${line + 1}: ${n.getText().replace(/\s+/g, ' ').slice(0, 100)}`);
    };
    const visit = (n: ts.Node): void => {
      const open = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null;
      if (open && rule.tags.has(open.tagName.getText())) {
        const names = attrNames(open);
        const hidden = /accessible=\{false\}|aria-hidden/.test(open.getText());
        if (!hidden && !names.some((x) => rule.labels.includes(x))) {
          let text = false;
          const look = (c: ts.Node): void => { if (rule.hasText(c)) text = true; ts.forEachChild(c, look); };
          if (ts.isJsxElement(n)) n.children.forEach(look);
          if (!text) report(n);
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return found;
}

// The check itself: a planted icon-only button is caught, a labelled one is not.
{
  const probe = (src: string, rule: Rule) => {
    const sf = ts.createSourceFile('x.tsx', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let bad = 0;
    const visit = (n: ts.Node): void => {
      const open = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null;
      if (open && rule.tags.has(open.tagName.getText()) && !attrNames(open).some((x) => rule.labels.includes(x))) {
        let text = false; const look = (c: ts.Node): void => { if (rule.hasText(c)) text = true; ts.forEachChild(c, look); };
        if (ts.isJsxElement(n)) n.children.forEach(look);
        if (!text) bad++;
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
    return bad;
  };
  assert.equal(probe('const a = <Press onPress={() => go(x > 1)}><IconChat /></Press>;', APP), 1, 'app: icon-only Press is caught');
  assert.equal(probe('const a = <Press onPress={() => go()} accessibilityLabel="Message"><IconChat /></Press>;', APP), 0);
  assert.equal(probe('const a = <Press onPress={() => go()}><Text>Send</Text></Press>;', APP), 0);
  assert.equal(probe('const a = <button onClick={() => f()}><svg /></button>;', WEB), 1, 'web: icon-only button is caught');
  assert.equal(probe('const a = <button aria-label="Close"><svg /></button>;', WEB), 0);
  assert.equal(probe('const a = <button>{label}</button>;', WEB), 0);
}

const missing = [...unlabelled('mobile/src', APP), ...unlabelled('app', WEB), ...unlabelled('components', WEB)];
assert.deepEqual(missing, [], `buttons a screen reader would read with no words:\n${missing.join('\n')}`);
console.log('buttonLabels: all checks passed');
