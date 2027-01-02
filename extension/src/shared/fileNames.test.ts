import { readdirSync } from "fs";
import { basename, dirname, extname, join } from "path";

const SRC = join(__dirname, "..");

// A Mac doesn't tell `Foo.tsx` from `foo.ts`: an import of "./Foo" finds the
// wrong one there, and only the iOS build - after the merge - would say so.
describe("file names", () => {
  it("differ by more than upper and lower case", () => {
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const file of readdirSync(SRC, { recursive: true }) as string[]) {
      const ext = extname(file);
      const isCode = /^\.[jt]sx?$/.test(ext);
      const name = join(dirname(file), basename(file, isCode ? ext : ""));
      const other = seen.get(name.toLowerCase());
      if (other && other !== name) clashes.push(`${other} / ${name}`);
      seen.set(name.toLowerCase(), name);
    }
    expect(seen.size).toBeGreaterThan(100);
    expect(clashes).toEqual([]);
  });
});
