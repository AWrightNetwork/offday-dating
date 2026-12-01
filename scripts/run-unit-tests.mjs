// Runs every tests/unit/*.test.ts, so a new test file is picked up without editing package.json.
import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const dir = new URL('../tests/unit/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.test.ts')).sort();
// Newer Node versions read TypeScript on their own; older ones need the flag.
const flags = process.features?.typescript ? ['--no-warnings'] : ['--experimental-strip-types', '--no-warnings'];
for (const f of files) {
  execFileSync(process.execPath, [...flags, new URL(f, dir).pathname], { stdio: 'inherit' });
}
console.log(`unit tests: ${files.length} files passed`);
