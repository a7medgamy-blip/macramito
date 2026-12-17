'use strict';

const crypto = require('crypto');
const cfg = require('../lib/config');
const catalog = require('../lib/catalog');
const gh = require('../lib/github');

const MAX_RECEIPT_B64 = 2.6 * 1024 * 1024; // ~1.9MB بعد التصغير في المتصفح

// نفس منطق الواجهة: «ج.م ٨٥٠» بتظهر «٨٥٠ ج.م» في نص عربي (RTL)
function money(n) {
  return 'ج.م ' + (Math.round(Number(n) || 0)).toLocaleString('ar-EG');
}

function orderId() {
  const t = Date.now().toString(36).toUpperCase();
  const r = Math.random().toString(36).slice(2, 4).toUpperCase();
  return 'MK-' + t + r;
}

function cairoTime(d) {
  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: 'Africa/Cairo',
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(d);
}

function paymentLabel(method) {
  const p = cfg.PAYMENT[method];
  return p ? p.label : method;
}

function orderText(order) {
  const lines = [];
  lines.push('🧶 أوردر جديد — مكرميتو');
  lines.push('رقم: ' + order.orderId);
  lines.push('وقت: ' + cairoTime(new Date(order.createdAt)));
  lines.push('');
  order.items.forEach((it, i) => {
    const opt = [it.size, it.color].filter(Boolean).join(' / ');
    lines.push(i + 1 + ') ' + it.name + ' × ' + it.qty + (opt ? ' — ' + opt : '') + ' = ' + money(it.price * it.qty));
  });
  lines.push('');
  lines.push('المجموع: ' + money(order.subtotal));
  if (order.discount > 0) lines.push('خصم أول أوردر: − ' + money(order.discount));
  lines.push('الإجمالي: ' + money(order.total) + ' (التوصيل بيتفق عليه)');
  lines.push('');
  lines.push('طريقة الدفع: ' + paymentLabel(order.payment.method));
  lines.push(order.payment.receiptPath ? 'صورة التحويل: مرفوعة (فوق)' : 'صورة التحويل: لسه — ابعت بيانات المحفظة للعميل على واتساب');
  lines.push('');
  lines.push('الاسم: ' + order.customer.name);
  lines.push('التليفون: ' + order.customer.phone);
  if (order.customer.gov) lines.push('المحافظة: ' + order.customer.gov);
  lines.push('العنوان: ' + order.customer.address);
  if (order.customer.note) lines.push('ملاحظة: ' + order.customer.note);
  return lines.join('\n');
}

async function tg(method, payload, isForm) {
  const token = process.env[cfg.TELEGRAM.tokenEnv];
  const chat = process.env[cfg.TELEGRAM.chatEnv];
  if (!token || !chat) return { sent: false, reason: 'telegram-not-configured' };
  const url = 'https://api.telegram.org/bot' + token + '/' + method;
  let res;
  if (isForm) {
    if (!payload.has('chat_id')) payload.append('chat_id', chat);
    const thread = process.env[cfg.TELEGRAM.threadEnv];
    if (thread && !payload.has('message_thread_id')) payload.append('message_thread_id', thread);
    res = await fetch(url, { method: 'POST', body: payload });
  } else {
    const body = { chat_id: chat, ...payload };
    const thread = process.env[cfg.TELEGRAM.threadEnv];
    if (thread) body.message_thread_id = Number(thread);
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  }
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.ok) {
    console.error('telegram', method, out);
    return { sent: false, reason: (out && out.description) || 'telegram-error' };
  }
  return { sent: true };
}

/** بيبعت الأوردر كامل (نص + صورة التحويل لو موجودة) — مستخدم في /api/order و/api/receipt */
async function notifyOrder(order, receiptB64) {
  if (cfg.CHANNEL !== 'telegram') return { sent: false, reason: 'channel-not-wired', photo: false };
  const text = await tg('sendMessage', { text: orderText(order), disable_web_page_preview: true }, false);
  let photo = false;
  if (text.sent && receiptB64) {
    try {
      const fd = new FormData();
      fd.append('caption', 'صورة تحويل ' + order.orderId + ' — ' + paymentLabel(order.payment.method));
      fd.append('photo', new Blob([Buffer.from(receiptB64, 'base64')], { type: 'image/jpeg' }), order.orderId + '.jpg');
      const r = await tg('sendPhoto', fd, true);
      photo = r.sent;
    } catch (e) {
      console.error('telegram-photo', e);
    }
  }
  return { sent: text.sent, photo, reason: text.sent ? undefined : text.reason };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'الطريقة دي مش مدعومة.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

    if (body.website) return res.status(400).json({ error: 'الأوردر مش مقبول.' });

    const customer = body.customer || {};
    const name = String(customer.name || '').trim().slice(0, 80);
    let phone = String(customer.phone || '').replace(/[^0-9+]/g, '').slice(0, 20);
    if (phone.startsWith('+20')) phone = '0' + phone.slice(3);
    else if (phone.startsWith('20') && phone.length === 12) phone = '0' + phone.slice(2);
    else if (phone.startsWith('1') && phone.length === 10) phone = '0' + phone;
    const gov = String(customer.gov || '').trim().slice(0, 40);
    const address = String(customer.address || '').trim().slice(0, 400);
    const note = String(customer.note || '').trim().slice(0, 400);

    if (name.length < 2) return res.status(400).json({ error: 'الاسم ناقص.' });
    if (!/^01[0125][0-9]{8}$/.test(phone)) return res.status(400).json({ error: 'رقم التليفون مش مظبوط.' });
    if (address.length < 8) return res.status(400).json({ error: 'العنوان ناقص.' });

    // ---------- طريقة الدفع (اسم بس، من غير أرقام) ----------
    const pay = body.payment || {};
    const method = String(pay.method || '');
    if (!cfg.PAYMENT[method]) return res.status(400).json({ error: 'اختار طريقة الدفع.' });

    // صورة التحويل اختيارية وقت الإرسال — ممكن تترفع بعدها من صفحة التأكيد
    const receipt = String(pay.receipt || '');
    if (receipt) {
      if (receipt.length > MAX_RECEIPT_B64) return res.status(413).json({ error: 'صورة التحويل كبيرة، جرّب صورة تانية.' });
      if (!/^[A-Za-z0-9+/=]+$/.test(receipt)) return res.status(400).json({ error: 'صورة التحويل مش مقروءة.' });
    }

    // ---------- المنتجات ----------
    const wanted = Array.isArray(body.items) ? body.items.slice(0, cfg.MAX_ITEMS) : [];
    if (!wanted.length) return res.status(400).json({ error: 'السلة فاضية.' });

    const catalogList = await catalog.readProducts();
    const items = [];
    for (const w of wanted) {
      const p = catalogList.filter((x) => x.id === String(w.id))[0];
      if (!p || p.hidden) continue;
      const qty = Math.max(1, Math.min(cfg.MAX_QTY_PER_ITEM, Math.round(Number(w.qty) || 1)));
      items.push({
        id: p.id,
        name: p.name,
        price: p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price,
        qty,
        size: String(w.size || '').slice(0, 30),
        color: String(w.color || '').slice(0, 30)
      });
    }
    if (!items.length) return res.status(400).json({ error: 'المنتجات اللي في السلة مش متاحة دلوقتي.' });

    const subtotal = items.reduce((n, i) => n + i.price * i.qty, 0);
    const discount = Math.round(subtotal * cfg.FIRST_ORDER_DISCOUNT);
    const id = orderId();
    const token = crypto.randomBytes(9).toString('hex');
    const receiptPath = receipt ? 'receipts/' + id + '.jpg' : '';

    const order = {
      orderId: id,
      createdAt: new Date().toISOString(),
      items,
      subtotal,
      discount,
      total: subtotal - discount,
      customer: { name, phone, gov, address, note },
      payment: { method, label: paymentLabel(method), receiptPath },
      status: receipt ? 'pending' : 'awaiting_receipt',
      uploadToken: token,
      channel: cfg.CHANNEL
    };

    let stored = true;
    try {
      if (receipt) await gh.putFile(cfg.ORDERS_REPO, receiptPath, receipt, 'صورة تحويل ' + id, 'base64');
      await gh.appendLine(cfg.ORDERS_REPO, cfg.ORDERS_PATH, JSON.stringify(order), 'أوردر جديد ' + id);
    } catch (e) {
      stored = false;
      console.error('orders-store', e);
    }

    let delivery = { sent: false, reason: 'channel-not-wired', photo: false };
    try {
      delivery = await notifyOrder(order, receipt || null);
    } catch (e) {
      console.error('telegram-send', e);
      delivery = { sent: false, reason: 'telegram-error', photo: false };
    }

    return res.status(200).json({
      ok: true,
      orderId: id,
      uploadToken: token,
      total: order.total,
      stored,
      delivered: delivery.sent,
      receiptDelivered: delivery.photo,
      deliveryReason: delivery.sent ? undefined : delivery.reason
    });
  } catch (err) {
    console.error('order', err);
    return res.status(500).json({ error: 'حصلت مشكلة وإحنا بنسجّل الأوردر، جرّب تاني.' });
  }
};

module.exports.notifyOrder = notifyOrder;
