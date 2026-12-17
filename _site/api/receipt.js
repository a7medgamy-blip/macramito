'use strict';

const supabase = require('../lib/supabase');
const { isAdmin, adminToken } = require('../lib/auth');
const { notifyOrder } = require('./order');

const MAX_RECEIPT_B64 = 2.6 * 1024 * 1024;

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // ---------- العميل بيرفع صورة التحويل بعد الأوردر ----------
  if (req.method === 'POST') {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const id = String(body.orderId || '').replace(/[^A-Za-z0-9-]/g, '');
      const token = String(body.token || '');
      const receipt = String(body.receipt || '');
      if (!id || !token) return res.status(400).json({ error: 'الأوردر مش معروف.' });
      if (!receipt) return res.status(400).json({ error: 'مفيش صورة.' });
      if (receipt.length > MAX_RECEIPT_B64) return res.status(413).json({ error: 'الصورة كبيرة، جرّب صورة تانية.' });
      if (!/^[A-Za-z0-9+/=]+$/.test(receipt)) return res.status(400).json({ error: 'الصورة مش مقروءة.' });

      const bytes = Math.floor((receipt.length * 3) / 4);
      await supabase.attachReceipt(id, token, 'image/jpeg', receipt, bytes);

      let delivery = { sent: false, photo: false };
      try {
        delivery = await notifyOrder({ orderId: id, createdAt: new Date().toISOString(), items: [], customer: {}, payment: { method: '' }, total: 0 }, receipt);
      } catch (e) {
        console.error('notify', e);
      }

      return res.status(200).json({ ok: true, orderId: id, delivered: delivery.sent, photo: delivery.photo });
    } catch (err) {
      console.error('receipt-post', err);
      const notAllowed = /not allowed/.test(String(err.message || ''));
      return res.status(notAllowed ? 403 : 500).json({
        error: notAllowed ? 'مش مسموح.' : 'مش قادرين نرفع الصورة دلوقتي، جرّب تاني.'
      });
    }
  }

  // ---------- الأدمن بيشوف الصورة ----------
  if (req.method === 'GET') {
    if (!isAdmin(req)) return res.status(401).json({ error: 'مش مصرّح.' });
    const id = String(req.query.id || '').replace(/[^A-Za-z0-9-]/g, '');
    if (!id) return res.status(400).json({ error: 'مفيش رقم أوردر.' });
    try {
      const rows = await supabase.adminReceipt(adminToken(), id);
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row || !row.data_b64) return res.status(404).json({ error: 'مفيش صورة تحويل للأوردر ده.' });
      const buf = Buffer.from(row.data_b64, 'base64');
      res.setHeader('Content-Type', row.mime || 'image/jpeg');
      res.setHeader('Content-Length', String(buf.length));
      return res.status(200).send(buf);
    } catch (err) {
      console.error('receipt', err);
      return res.status(500).json({ error: 'مش قادرين نجيب الصورة دلوقتي.' });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'الطريقة دي مش مدعومة.' });
};
