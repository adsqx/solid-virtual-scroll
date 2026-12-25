// Usage: node report.mjs [results-directory] — medians (min–max) of every number in the JSON files.
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const directory = resolve(process.argv[2] ?? new URL('results', import.meta.url).pathname);
const groups = new Map();
for (const file of (await readdir(directory)).filter(name => name.endsWith('.json')).sort()) {
  const report = JSON.parse(await readFile(resolve(directory, file), 'utf8'));
  if (!report.samples) continue;
  const title = [report.scenario, report.count, report.fixed ? 'fixed 40 px' : 'variable'].join(' · ');
  const group = groups.get(title) ?? groups.set(title, new Map()).get(title);
  for (const sample of report.samples) {
    const key = sample.framework + ' ' + sample.name;
    (group.get(key) ?? group.set(key, []).get(key)).push(sample);
  }
}
const digits = value => Math.abs(value) >= 100 ? value.toFixed(0) : Math.abs(value) >= 10 ? value.toFixed(0) : String(Math.round(value * 100) / 100);
const median = values => {
  const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
function cell(samples, field) {
  const values = samples.map(s => s[field]).filter(v => v !== undefined);
  if (!values.length) return '—';
  if (values.some(Array.isArray)) return values[0].map(v => v === null ? 'miss' : digits(v)).join(' ');
  const numbers = values.filter(v => v !== null);
  if (!numbers.length) return 'lost';
  const low = Math.min(...numbers), high = Math.max(...numbers);
  return digits(median(numbers)) + (digits(low) === digits(high) ? '' : ' (' + digits(low) + '–' + digits(high) + ')');
}
for (const [title, group] of groups) {
  console.log('\n## ' + title + '\n');
  const fields = [...new Set([...group.values()].flat().flatMap(Object.keys))]
    .filter(f => !['framework', 'name', 'round', 'seek'].includes(f));
  console.log('| library | n | ' + fields.join(' | ') + ' |');
  console.log('|---|---:|' + fields.map(() => '---:|').join(''));
  for (const [key, samples] of [...group].sort(([a], [b]) => a.localeCompare(b)))
    console.log('| ' + key + ' | ' + samples.length + ' | ' + fields.map(f => cell(samples, f)).join(' | ') + ' |');
}
