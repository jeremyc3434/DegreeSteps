'use strict';

function researchConcurrency(value) {
  if (value === undefined || value === '') return 2;
  if (value === '1' || value === 1) return 1;
  if (value === '2' || value === 2) return 2;
  throw new Error('RESEARCH_BROWSER_CONCURRENCY must be 1 or 2.');
}

// A device failure must not close the shared browser while another device is
// running, or prevent the remaining widths from being checked.
async function runDevicePool(devices, run, concurrency = 2) {
  concurrency = researchConcurrency(concurrency);
  const results = new Array(devices.length);
  let cursor = 0;
  async function worker() {
    while (cursor < devices.length) {
      const index = cursor++;
      try { results[index] = {status: 'fulfilled', value: await run(devices[index], index)}; }
      catch (reason) { results[index] = {status: 'rejected', reason}; }
    }
  }
  await Promise.all(Array.from({length: Math.min(concurrency, devices.length)}, worker));
  return results;
}

module.exports = {researchConcurrency, runDevicePool};
