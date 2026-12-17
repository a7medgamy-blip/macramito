'use strict';

const cfg = require('../lib/config');
const gh = require('../lib/github');
const { isAdmin } = require('../lib/auth');

const MAX_BYTES = 1400 * 1024; // ~1.4MB base64 → ~1MB صورة

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'الطريقة دي مش مدعومة.' });
  }
  if (!isAdmin(req)) return res.status(401).json({ error: 'مش مصرّح.' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const data = String(body.data || '');
    if (!data) return res.status(400).json({ error: 'مفيش صورة.' });
    if (data.length > MAX_BYTES) return res.status(413).json({ error: 'الصورة كبيرة، جرّب صورة تانية.' });
    if (!/^[A-Za-z0-9+/=]+$/.test(data)) return res.status(400).json({ error: 'الصيغة مش مفهومة.' });

    const name = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) + '.jpg';
    const path = cfg.IMAGES_DIR + '/' + name;
    await gh.putFile(cfg.DATA_REPO, path, data, 'صورة منتج: ' + name, 'base64');
    return res.status(200).json({ ok: true, url: gh.rawUrl(cfg.DATA_REPO, path) });
  } catch (err) {
    console.error('upload', err);
    return res.status(500).json({ error: 'الصورة مش راضية تترفع، جرّب تاني.' });
  }
};
