import { readdirSync, readFileSync } from "fs";
import { join, relative, resolve } from "path";
import ts from "typescript";

/**
 * The words the app speaks are set in a serif, where typewriter punctuation
 * shows: a straight ' in "you're", a hyphen standing in for a dash, three loose
 * periods. Copy is written with ’, – and … in source, so what is read in the
 * code is what is drawn. This walks every string and JSX text we ship.
 */

const SRC_DIR = resolve(__dirname, "..");
const NOT_SHIPPED = /\.test\.|__tests__|test-utils|styleguide|\.d\.ts$/;
// GLSL source: its minus signs aren't dashes, and nobody reads it on screen.
const SHADER = /Shader\.ts$/;

const TYPEWRITER = [
  { what: "straight apostrophe (use ’)", pattern: /[A-Za-z]'[a-z]/ },
  { what: "hyphen as a dash (use –)", pattern: /[a-z.,] - [a-z]/ },
  { what: "three periods (use …)", pattern: /[a-z]\.\.\.(?![.a-z])/ },
];

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) &&
      !NOT_SHIPPED.test(path) &&
      !SHADER.test(path)
      ? [path]
      : [];
  });

// Log lines, thrown errors, imports and SVG markup are code, not copy.
const isCode = (node: ts.Node, file: ts.SourceFile): boolean => {
  for (let p = node.parent; p && !ts.isBlock(p); p = p.parent) {
    if (ts.isImportDeclaration(p)) return true;
    if (ts.isCallExpression(p) && /^console\./.test(p.expression.getText(file)))
      return true;
    if (ts.isNewExpression(p) && /Error$/.test(p.expression.getText(file)))
      return true;
  }
  return false;
};

const typewriterCopyIn = (path: string): string[] => {
  const file = ts.createSourceFile(
    path,
    readFileSync(path, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isStringLiteralLike(node) ||
      ts.isJsxText(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddleOrTemplateTail(node)
    ) {
      for (const { what, pattern } of TYPEWRITER) {
        if (
          pattern.test(node.text) &&
          !/<svg|url\(/.test(node.text) &&
          !isCode(node, file)
        ) {
          found.push(`${relative(SRC_DIR, path)}: ${what} - ${node.text}`);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
};

describe("copy punctuation", () => {
  it("sets every shipped string with real punctuation", () => {
    expect(sourceFiles(SRC_DIR).flatMap(typewriterCopyIn)).toEqual([]);
  });
});
