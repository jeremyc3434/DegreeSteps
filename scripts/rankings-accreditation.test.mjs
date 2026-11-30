import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { promisify } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const run = promisify(execFile);

test('official accreditation identities and statuses pass offline Python regressions', { timeout: 35_000 }, async () => {
  let result;
  try {
    result = await run('python3', ['content/rankings/accreditation/test_import_accreditation.py'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 30_000,
      maxBuffer: 1024 * 1024,
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
    });
  } catch (error) {
    assert.fail(`Offline accreditation regressions failed (${error.code || error.signal || error.message}).\n${error.stdout || ''}\n${error.stderr || ''}`);
  }
  const output = [result.stdout, result.stderr].filter(Boolean).join('\n');
  assert.match(output, /Ran \d+ tests/, `Python did not report its regression results.\n${output}`);
});
