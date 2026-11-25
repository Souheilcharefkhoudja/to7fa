// Shared helpers for reading and writing stock.json in the GitHub repo.
// Needs the GITHUB_TOKEN environment variable in Vercel (fine-grained, Contents: read & write on to7fa).
const OWNER = process.env.GITHUB_OWNER || 'Souheilcharefkhoudja';
const REPO = process.env.GITHUB_REPO || 'to7fa';
const BRANCH = process.env.GITHUB_BRANCH || 'main';
const FILE = 'stock.json';
const API = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${FILE}`;

function headers() {
  const t = process.env.GITHUB_TOKEN;
  if (!t) { const e = new Error('GITHUB_TOKEN is not set'); e.status = 503; throw e; }
  return { Authorization: `Bearer ${t}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'tuhfa-stock' };
}

async function readStock() {
  const r = await fetch(`${API}?ref=${BRANCH}`, { headers: headers(), cache: 'no-store' });
  if (r.status === 404) return { data: { updated: null, stock: {} }, sha: null };
  if (!r.ok) { const e = new Error('GitHub read failed: ' + r.status); e.status = 502; throw e; }
  const f = await r.json();
  const data = JSON.parse(Buffer.from(f.content, 'base64').toString('utf8'));
  if (!data.stock || typeof data.stock !== 'object') data.stock = {};
  return { data, sha: f.sha };
}

async function writeStock(data, sha, message) {
  const body = { message, branch: BRANCH, content: Buffer.from(JSON.stringify(data, null, 1)).toString('base64') };
  if (sha) body.sha = sha;
  const r = await fetch(API, { method: 'PUT', headers: { ...headers(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 409 || r.status === 422) { const e = new Error('conflict'); e.status = 409; throw e; }
  if (!r.ok) { const e = new Error('GitHub write failed: ' + r.status); e.status = 502; throw e; }
  return r.json();
}

module.exports = { readStock, writeStock };
