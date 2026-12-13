import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeNetlifyApiUrl } from './app.ts';

test('normalizeNetlifyApiUrl preserves /api paths and query strings', () => {
  assert.equal(normalizeNetlifyApiUrl('/api/tables'), '/api/tables');
  assert.equal(normalizeNetlifyApiUrl('/api/tables/3/leaderboard?limit=10'), '/api/tables/3/leaderboard?limit=10');
});

test('normalizeNetlifyApiUrl rewrites /.netlify/functions/api prefix cleanly', () => {
  assert.equal(normalizeNetlifyApiUrl('/.netlify/functions/api/tables'), '/api/tables');
  assert.equal(normalizeNetlifyApiUrl('/.netlify/functions/api/runs/start?mode=ranked'), '/api/runs/start?mode=ranked');
  assert.equal(normalizeNetlifyApiUrl('/.netlify/functions/api'), '/api');
});

test('normalizeNetlifyApiUrl prefixes bare function subpaths with /api', () => {
  assert.equal(normalizeNetlifyApiUrl('/tables'), '/api/tables');
  assert.equal(normalizeNetlifyApiUrl('/health'), '/api/health');
  assert.equal(normalizeNetlifyApiUrl('/'), '/api');
});
