import { access, copyFile, readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
try {
  await access('.env');
  console.log('Existing .env preserved.');
} catch {
  await copyFile('.env.example', '.env');
  const value = await readFile('.env', 'utf8');
  await writeFile(
    '.env',
    value.replace(
      'replace-with-a-random-secret-at-least-32-characters',
      randomBytes(48).toString('hex'),
    ),
    { mode: 0o600 },
  );
  console.log('Created .env with a random session secret.');
}
execFileSync('npx', ['prisma', 'generate'], { stdio: 'inherit' });
await import('./assets.mjs');
console.log(
  'Next: npm run analysis:setup; docker compose up -d db; npm run db:migrate; npm run dev; npm run worker (another terminal).',
);
