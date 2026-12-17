'use strict';

const cfg = require('../lib/config');
const gh = require('../lib/github');
const { isAdmin } = require('../lib/auth');

function parseLog(text) {
  return (text || '')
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
    .filter(Boolean);
}

function buildOrders(lines) {
  const orders = new Map();
  const decisions = new Map();
  const receipts = new Map();
  for (const row of lines) {
    if (!row || !row.orderId) continue;
    if (row.type === 'decision') decisions.set(row.orderId, row);
    else if (row.type === 'receipt') receipts.set(row.orderId, row);
    else if (!row.type) orders.set(row.orderId, row);
  }
  return Array.from(orders.values())
    .map((o) => {
      const d = decisions.get(o.orderId);
      const r = receipts.get(o.orderId);
      const payment = { ...(o.payment || {}) };
      if (r && r.receiptPath) payment.receiptPath = r.receiptPath;
      let status = o.status || 'pending';
      if (r) status = 'pending';
      if (d) status = d.status;
      const copy = { ...o, payment, status, decidedAt: d ? d.at : null };
      delete copy.uploadToken;
      return copy;
    })
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAdmin(req)) return res.status(401).json({ error: 'مش مصرّح.' });

  try {
    if (req.method === 'GET') {
      const file = await gh.getFile(cfg.ORDERS_REPO, cfg.ORDERS_PATH);
      const orders = buildOrders(parseLog(file.text)).slice(0, 200);
      return res.status(200).json({ orders });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const orderId = String(body.orderId || '').trim();
      const decision = String(body.decision || '');
      if (!orderId || !['confirmed', 'rejected'].includes(decision)) {
        return res.status(400).json({ error: 'قرار مش مفهوم.' });
      }
      const file = await gh.getFile(cfg.ORDERS_REPO, cfg.ORDERS_PATH);
      const lines = parseLog(file.text);
      const exists = lines.some((r) => r.orderId === orderId && r.type !== 'decision');
      if (!exists) return res.status(404).json({ error: 'الأوردر مش موجود.' });

      await gh.appendLine(
        cfg.ORDERS_REPO,
        cfg.ORDERS_PATH,
        JSON.stringify({
          type: 'decision',
          orderId,
          status: decision,
          at: new Date().toISOString(),
          by: 'owner'
        }),
        (decision === 'confirmed' ? 'تأكيد دفع ' : 'رفض دفع ') + orderId
      );
      return res.status(200).json({ ok: true, orderId, status: decision });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'الطريقة دي مش مدعومة.' });
  } catch (err) {
    console.error('orders', err);
    return res.status(500).json({ error: 'مش قادرين نقرا الطلبات دلوقتي.' });
  }
};
