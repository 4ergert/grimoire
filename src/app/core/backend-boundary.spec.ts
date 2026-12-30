import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(process.cwd(), 'src', 'app');

describe('Backend boundary', () => {
  it('keeps Firebase behind the backend interfaces', () => {
    const usesFirebase = readdirSync(ROOT, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
      // Matches the Firebase packages as well as the project's own Firebase files.
      .filter((file) => /(from|import\()\s*'[^']*\bfirebase\b/.test(readFileSync(join(ROOT, file), 'utf8')))
      .map((file) => file.replaceAll('\\', '/'))
      .sort();

    expect(usesFirebase).toEqual([
      'core/auth/firebase-auth.ts',
      'core/backend.providers.ts',
      'core/firebase.ts',
      'core/library/firebase-library.ts',
    ]);
  });
});
