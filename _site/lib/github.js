'use strict';

const cfg = require('./config');

function token() {
  const t = process.env.GH_TOKEN;
  if (!t) throw new Error('GH_TOKEN مش متظبط على السيرفر.');
  return t;
}

async function gh(path, options = {}) {
  const res = await fetch('https://api.github.com' + path, {
    ...options,
    headers: {
      Authorization: 'Bearer ' + token(),
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'macramito-store',
      ...(options.headers || {})
    }
  });
  if (res.status === 404) return { notFound: true, res };
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error('GitHub: ' + (body.message || res.status));
  }
  return { res, body };
}

/** يقرأ ملف نصي من الريبو. بيرجّع { text, sha } أو { text: null, sha: null } لو مش موجود. */
async function getFile(repo, path) {
  const r = await gh(`/repos/${repo}/contents/${encodeURI(path)}?ref=${cfg.BRANCH}`);
  if (r.notFound) return { text: null, sha: null };
  const content = Buffer.from(r.body.content || '', 'base64').toString('utf8');
  return { text: content, sha: r.body.sha };
}

/** يكتب ملف (نص أو base64) — بيعمل update لو الملف موجود. */
async function putFile(repo, path, content, message, encoding = 'utf8') {
  let sha = null;
  try {
    const cur = await gh(`/repos/${repo}/contents/${encodeURI(path)}?ref=${cfg.BRANCH}`);
    if (!cur.notFound) sha = cur.body.sha;
  } catch (e) {
    /* الملف مش موجود */
  }
  const body = {
    message,
    branch: cfg.BRANCH,
    content: encoding === 'base64' ? content : Buffer.from(content, 'utf8').toString('base64')
  };
  if (sha) body.sha = sha;
  const r = await gh(`/repos/${repo}/contents/${encodeURI(path)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return r.body;
}

/** يضيف سطر لملف JSONL. */
async function appendLine(repo, path, line, message) {
  const cur = await getFile(repo, path);
  const text = (cur.text || '').replace(/\s+$/, '');
  const next = (text ? text + '\n' : '') + line + '\n';
  return putFile(repo, path, next, message);
}

function rawUrl(repo, path) {
  return `https://raw.githubusercontent.com/${repo}/${cfg.BRANCH}/${path}`;
}

module.exports = { getFile, putFile, appendLine, rawUrl };
