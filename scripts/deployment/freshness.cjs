'use strict';
/**
 * Re-read main HEAD and promotion pointers from the GitHub API and decide
 * whether this workflow run is still the current release.
 *
 * Executed only from the workflow's trusted tooling checkout. Pointer
 * values are treated as data and compared with expected SHAs supplied
 * through the environment; nothing fetched here is executed or
 * interpolated into a shell script.
 */
const fs = require('node:fs');

const SHA_RE = /^[0-9a-f]{40}$/;
const REPOSITORY_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

function assertSha(name, value) {
  if (!SHA_RE.test(value || '')) throw new Error(`${name} is not a full commit SHA`);
}

function evaluateFreshness(current, expected) {
  for (const [name, value] of Object.entries({ ...current, ...expected })) {
    assertSha(name, value);
  }
  return current.head === expected.head &&
    current.prod === expected.prod &&
    current.ayan === expected.ayan &&
    current.aliya === expected.aliya;
}

async function fetchJson(fetchImpl, url, token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'mathachoo-deployment-freshness',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetchImpl(url, {
    headers,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(`GitHub API request failed: HTTP ${response.status} for ${url}`);
  }
  return response.json();
}

async function fetchFreshness(fetchImpl, env) {
  if (!REPOSITORY_RE.test(env.GITHUB_REPOSITORY || '')) {
    throw new Error('GITHUB_REPOSITORY is not owner/name');
  }
  const expected = {
    head: env.GITHUB_SHA,
    prod: env.EXPECTED_PROD_SHA,
    ayan: env.EXPECTED_AYAN_SHA,
    aliya: env.EXPECTED_ALIYA_SHA,
  };
  for (const [name, value] of Object.entries(expected)) assertSha(name, value);

  const api = (env.GITHUB_API_URL || 'https://api.github.com').replace(/\/+$/, '');
  const repo = env.GITHUB_REPOSITORY;
  const token = env.GH_TOKEN || '';
  const branch = await fetchJson(fetchImpl, `${api}/repos/${repo}/branches/main`, token);
  const current = { head: branch && branch.commit && branch.commit.sha };
  for (const [key, file] of [
    ['prod', 'PRODUCTION_SHA'],
    ['ayan', 'AYAN_SHA'],
    ['aliya', 'ALIYA_SHA'],
  ]) {
    const data = await fetchJson(
      fetchImpl,
      `${api}/repos/${repo}/contents/${file}?ref=main`,
      token,
    );
    if (!data || data.encoding !== 'base64' || typeof data.content !== 'string') {
      throw new Error(`${file} response was not base64 file content`);
    }
    current[key] = Buffer.from(data.content, 'base64').toString('utf8').replace(/\s+/g, '');
  }
  return { current, expected, deploy: evaluateFreshness(current, expected) };
}

async function main() {
  const { deploy } = await fetchFreshness(fetch, process.env);
  console.log(deploy
    ? 'main HEAD and pointers are current; deploy may proceed'
    : 'a newer push landed; skipping deploy');
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `deploy=${deploy}\n`);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { evaluateFreshness, fetchFreshness };
