'use strict';

const cfg = require('../lib/config');
const catalog = require('../lib/catalog');
const gh = require('../lib/github');

function money(n) {
  return (Math.round(Number(n) || 0)).toLocaleString('en-US') + ' ج.م';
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

function orderText(order) {
  const lines = [];
  lines.push('🧶 أوردر جديد — مكرميتو');
  lines.push('رقم: ' + order.orderId);
  lines.push('وقت: ' + cairoTime(new Date(order.createdAt)));
  lines.push('');
  order.items.forEach((it, i) => {
    const opt = [it.size, it.color].filter(Boolean).join(' / ');
    lines.push(
      i + 1 + ') ' + it.name + ' × ' + it.qty +
      (opt ? ' — ' + opt : '') +
      ' = ' + money(it.price * it.qty)
    );
  });
  lines.push('');
  lines.push('المجموع: ' + money(order.subtotal));
  if (order.discount > 0) lines.push('خصم أول أوردر: − ' + money(order.discount));
  lines.push('الإجمالي: ' + money(order.total) + ' (التوصيل بيتفق عليه)');
  lines.push('');
  lines.push('الاسم: ' + order.customer.name);
  lines.push('التليفون: ' + order.customer.phone);
  if (order.customer.gov) lines.push('المحافظة: ' + order.customer.gov);
  lines.push('العنوان: ' + order.customer.address);
  if (order.customer.note) lines.push('ملاحظة: ' + order.customer.note);
  return lines.join('\n');
}

async function sendTelegram(text) {
  const token = process.env[cfg.TELEGRAM.tokenEnv];
  const chat = process.env[cfg.TELEGRAM.chatEnv];
  if (!token || !chat) return { sent: false, reason: 'telegram-not-configured' };
  const payload = { chat_id: chat, text, disable_web_page_preview: true };
  const thread = process.env[cfg.TELEGRAM.threadEnv];
  if (thread) payload.message_thread_id = Number(thread);
  const res = await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.ok) {
    console.error('telegram', body);
    return { sent: false, reason: (body && body.description) || 'telegram-error' };
  }
  return { sent: true };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'الطريقة دي مش مدعومة.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

    // مصيدة سبام بسيطة: الفيلد المخفي لازم يفضل فاضي
    if (body.website) return res.status(400).json({ error: 'الأوردر مش مقبول.' });

    const customer = body.customer || {};
    const name = String(customer.name || '').trim().slice(0, 80);
    const phone = String(customer.phone || '').replace(/[\s\-()]/g, '').slice(0, 20);
    const gov = String(customer.gov || '').trim().slice(0, 40);
    const address = String(customer.address || '').trim().slice(0, 400);
    const note = String(customer.note || '').trim().slice(0, 400);

    if (name.length < 2) return res.status(400).json({ error: 'الاسم ناقص.' });
    if (!/^(\+?20)?1[0125][0-9]{8}$/.test(phone)) return res.status(400).json({ error: 'رقم التليفون مش مظبوط.' });
    if (address.length < 8) return res.status(400).json({ error: 'العنوان ناقص.' });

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
    const order = {
      orderId: orderId(),
      createdAt: new Date().toISOString(),
      items,
      subtotal,
      discount,
      total: subtotal - discount,
      customer: { name, phone, gov, address, note },
      channel: cfg.CHANNEL
    };

    let stored = true;
    try {
      await gh.appendLine(
        cfg.ORDERS_REPO,
        cfg.ORDERS_PATH,
        JSON.stringify(order),
        'أوردر جديد ' + order.orderId
      );
    } catch (e) {
      stored = false;
      console.error('orders-store', e);
    }

    let delivery = { sent: false, reason: 'channel-not-wired' };
    if (cfg.CHANNEL === 'telegram') {
      try {
        delivery = await sendTelegram(orderText(order));
      } catch (e) {
        console.error('telegram-send', e);
        delivery = { sent: false, reason: 'telegram-error' };
      }
    }

    return res.status(200).json({
      ok: true,
      orderId: order.orderId,
      total: order.total,
      stored,
      delivered: delivery.sent,
      deliveryReason: delivery.sent ? undefined : delivery.reason
    });
  } catch (err) {
    console.error('order', err);
    return res.status(500).json({ error: 'حصلت مشكلة وإحنا بنسجّل الأوردر، جرّب تاني.' });
  }
};
