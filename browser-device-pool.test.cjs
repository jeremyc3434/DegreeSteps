'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {researchConcurrency, runDevicePool} = require('./test-support/browser-device-pool.cjs');
const deferred = () => {let resolve; const promise = new Promise(accept => {resolve = accept;}); return {promise, resolve};};

test('research concurrency defaults to two and permits only the serial comparison or bounded parallel run', () => {
  assert.equal(researchConcurrency(undefined), 2);
  assert.equal(researchConcurrency(''), 2);
  for (const value of ['1', 1]) assert.equal(researchConcurrency(value), 1);
  for (const value of ['2', 2]) assert.equal(researchConcurrency(value), 2);
  for (const value of ['0', '3', '4', '1.5', '2junk', '-1', null, NaN]) assert.throws(() => researchConcurrency(value), /must be 1 or 2/);
});

test('two workers overlap contexts, retain input order and execute all five devices exactly once', async () => {
  const devices = ['desktop', 'tablet', 'phone', 'small-phone', 'no-js-phone'];
  const gates = devices.map(deferred), started = [], finished = [];
  let active = 0, peak = 0;
  const running = runDevicePool(devices, async (device, index) => {
    started.push(device); active++; peak = Math.max(peak, active);
    try { await gates[index].promise; finished.push(device); return device; }
    finally { active--; }
  });
  assert.deepEqual(started, devices.slice(0, 2));
  gates[1].resolve(); await new Promise(setImmediate);
  assert.deepEqual(started, devices.slice(0, 3));
  for (const gate of gates) gate.resolve();
  const results = await running;
  assert.equal(peak, 2); assert.equal(active, 0);
  assert.deepEqual(started, devices); assert.equal(new Set(finished).size, 5);
  assert.deepEqual(results.map(result => [result.status, result.value]), devices.map(device => ['fulfilled', device]));
});

test('setup failures and failed journeys drain every context and its teardown before the pool returns', async () => {
  const devices = ['setup-fails', 'in-flight', 'journey-fails', 'remaining-js', 'remaining-no-js'];
  const inFlight = deferred(), released = [], started = [], closed = [];
  const setupError = Error('Synthetic context setup failure'), journeyError = Error('Synthetic assertion failure');
  let settled = false;
  const running = runDevicePool(devices, async device => {
    started.push(device);
    try {
      if (device === 'setup-fails') throw setupError;
      if (device === 'in-flight') await inFlight.promise;
      if (device === 'journey-fails') throw journeyError;
      released.push(device); return device;
    } finally { closed.push(device); }
  }).then(results => {settled = true; return results;});
  await new Promise(setImmediate);
  assert.deepEqual(started, devices, 'A failure does not skip later devices.');
  assert.equal(settled, false, 'The shared browser must stay open for the in-flight device.');
  assert(!closed.includes('in-flight'));
  inFlight.resolve(); const results = await running;
  assert.equal(closed.length, devices.length);
  assert.equal(results[0].reason, setupError); assert.equal(results[2].reason, journeyError);
  assert.deepEqual(results.map(result => result.status), ['rejected', 'fulfilled', 'rejected', 'fulfilled', 'fulfilled']);
  assert(released.includes('in-flight'));
});

test('serial comparison keeps the same complete workload without overlap', async () => {
  const devices = ['desktop', 'tablet', 'phone', 'small-phone', 'no-js-phone'];
  let active = 0, peak = 0;
  const started = [], results = await runDevicePool(devices, async device => {
    started.push(device); active++; peak = Math.max(peak, active);
    await new Promise(setImmediate); active--; return device;
  }, 1);
  assert.equal(peak, 1); assert.deepEqual(started, devices);
  assert.deepEqual(results.map(result => result.value), devices);
});
