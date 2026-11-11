// Marks tasks done in specs/001-auth-screens/tasks.md (T006).
// Usage: npx tsx scripts/mark-tasks.ts T001 [T002 …]
import { readFileSync, writeFileSync } from 'node:fs';

const TASKS_FILE = 'specs/001-auth-screens/tasks.md';

const ids = process.argv.slice(2);
if (ids.length === 0) {
  console.error('usage: npx tsx scripts/mark-tasks.ts T001 [T002 …]');
  process.exit(1);
}

let content = readFileSync(TASKS_FILE, 'utf8');
for (const id of ids) {
  const pattern = new RegExp(`- \\[ \\] (${id}\\b)`, 'i');
  if (!pattern.test(content)) {
    console.error(`unchecked task not found: ${id}`);
    process.exit(1);
  }
  content = content.replace(pattern, '- [x] $1');
  console.log(`marked: ${id}`);
}
writeFileSync(TASKS_FILE, content);
