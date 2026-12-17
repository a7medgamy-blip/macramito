'use strict';

const cfg = require('../lib/config');
const supabase = require('../lib/supabase');
const { adminToken, isAdmin } = require('../lib/auth');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isAdmin(req)) return res.status(401).json({ error: 'مش مصرّح.' });

  try {
    if (req.method === 'GET') {
      // تنظيف فرصة-فرصة (لو مفيش cron شغال) — مش بيوقف الطلب لو فشل
      const rows = await supabase.adminOrders(adminToken());
      const orders = (rows || []).map((r) => {
        const p = r.payload || {};
        return {
          orderId: r.orderId,
          createdAt: r.createdAt,
          status: r.status,
          total: r.total,
          subtotal: p.subtotal,
          discount: p.discount,
          items: p.items || [],
          customer: p.customer || {},
          payment: Object.assign({}, p.payment || {}, { receiptPath: r.hasReceipt ? 'receipt' : '' }),
          hasReceipt: !!r.hasReceipt,
          receiptAt: r.receiptAt || null
        };
      });
      return res.status(200).json({ orders });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const orderId = String(body.orderId || '').trim();
      const decision = String(body.decision || '');
      if (!orderId || !['confirmed', 'rejected'].includes(decision)) {
        return res.status(400).json({ error: 'قرار مش مفهوم.' });
      }
      const ok = await supabase.adminDecision(adminToken(), orderId, decision);
      if (!ok) return res.status(404).json({ error: 'الأوردر مش موجود.' });
      return res.status(200).json({ ok: true, orderId, status: decision });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'الطريقة دي مش مدعومة.' });
  } catch (err) {
    console.error('orders', err);
    return res.status(500).json({ error: 'مش قادرين نقرا الطلبات دلوقتي.' });
  }
};
