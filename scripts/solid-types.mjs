import { readFile, readdir, writeFile } from 'node:fs/promises';

// `#solid` resolves by a condition the compiler of a page does not have to know. The declarations name their own twin.
const [folder, twin] = process.argv.slice(2);
for (const name of await readdir(folder)) if (name.endsWith('.d.ts')) {
  const text = await readFile(folder + '/' + name, 'utf8');
  if (/['"]#solid['"]/.test(text)) await writeFile(folder + '/' + name, text.replace(/(['"])#solid\1/g, `'./${twin}.js'`));
}
