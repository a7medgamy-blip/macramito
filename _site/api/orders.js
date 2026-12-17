'use strict';

const cfg = require('../lib/config');
const gh = require('../lib/github');
const { isAdmin } = require('../lib/auth');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'الطريقة دي مش مدعومة.' });
  }
  if (!isAdmin(req)) return res.status(401).json({ error: 'مش مصرّح.' });

  try {
    const file = await gh.getFile(cfg.ORDERS_REPO, cfg.ORDERS_PATH);
    const orders = (file.text || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch (e) {
          return null;
        }
      })
      .filter(Boolean)
      .reverse()
      .slice(0, 100);
    return res.status(200).json({ orders });
  } catch (err) {
    console.error('orders', err);
    return res.status(500).json({ error: 'مش قادرين نقرا الطلبات دلوقتي.' });
  }
};
