'use strict';

const cfg = require('../lib/config');
const gh = require('../lib/github');
const { isAdmin } = require('../lib/auth');
const { notifyOrder } = require('./order');

const MAX_RECEIPT_B64 = 2.6 * 1024 * 1024;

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

function findOrder(lines, id) {
  return lines.filter((r) => r.orderId === id && !r.type).pop();
}

function findReceipt(lines, id) {
  const ev = lines.filter((r) => r.type === 'receipt' && r.orderId === id).pop();
  if (ev && ev.receiptPath) return ev.receiptPath;
  const o = findOrder(lines, id);
  return o && o.payment ? o.payment.receiptPath || '' : '';
}

async function readBytes(path) {
  const res = await fetch(
    'https://api.github.com/repos/' + cfg.ORDERS_REPO + '/contents/' + encodeURI(path) + '?ref=' + cfg.BRANCH,
    {
      headers: {
        Authorization: 'Bearer ' + process.env.GH_TOKEN,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'macramito-store'
      }
    }
  );
  if (!res.ok) return null;
  const body = await res.json();
  return Buffer.from(body.content || '', 'base64');
}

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

      const log = await gh.getFile(cfg.ORDERS_REPO, cfg.ORDERS_PATH);
      const lines = parseLog(log.text);
      const order = findOrder(lines, id);
      if (!order) return res.status(404).json({ error: 'الأوردر مش موجود.' });
      if (!order.uploadToken || order.uploadToken !== token) return res.status(403).json({ error: 'مش مسموح.' });

      const path = 'receipts/' + id + '.jpg';
      await gh.putFile(cfg.ORDERS_REPO, path, receipt, 'صورة تحويل ' + id, 'base64');
      await gh.appendLine(
        cfg.ORDERS_REPO,
        cfg.ORDERS_PATH,
        JSON.stringify({ type: 'receipt', orderId: id, receiptPath: path, at: new Date().toISOString() }),
        'رفع صورة تحويل ' + id
      );

      order.payment = { ...(order.payment || {}), receiptPath: path };
      let delivery = { sent: false, photo: false };
      try {
        delivery = await notifyOrder(order, receipt);
      } catch (e) {
        console.error('notify', e);
      }

      return res.status(200).json({ ok: true, orderId: id, delivered: delivery.sent, photo: delivery.photo });
    } catch (err) {
      console.error('receipt-post', err);
      return res.status(500).json({ error: 'مش قادرين نرفع الصورة دلوقتي، جرّب تاني.' });
    }
  }

  // ---------- الأدمن بيشوف الصورة ----------
  if (req.method === 'GET') {
    if (!isAdmin(req)) return res.status(401).json({ error: 'مش مصرّح.' });
    const id = String(req.query.id || '').replace(/[^A-Za-z0-9-]/g, '');
    if (!id) return res.status(400).json({ error: 'مفيش رقم أوردر.' });
    try {
      const log = await gh.getFile(cfg.ORDERS_REPO, cfg.ORDERS_PATH);
      const path = findReceipt(parseLog(log.text), id);
      if (!path) return res.status(404).json({ error: 'مفيش صورة تحويل للأوردر ده.' });
      const buf = await readBytes(path);
      if (!buf) return res.status(404).json({ error: 'الصورة مش موجودة.' });
      res.setHeader('Content-Type', 'image/jpeg');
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
