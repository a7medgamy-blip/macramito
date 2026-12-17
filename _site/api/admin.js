'use strict';

const { adminToken, safeEqual } = require('../lib/auth');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'الطريقة دي مش مدعومة.' });
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const given = String(body.password || '');
    if (!given) return res.status(400).json({ error: 'اكتب الباسورد.' });
    if (!safeEqual(given, process.env.ADMIN_PASSWORD || '')) {
      return res.status(401).json({ error: 'الباسورد غلط.' });
    }
    return res.status(200).json({ token: adminToken() });
  } catch (err) {
    console.error('admin', err);
    return res.status(500).json({ error: 'حصلت مشكلة في السيرفر، جرّب تاني.' });
  }
};
