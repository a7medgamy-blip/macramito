'use strict';

const cfg = require('../lib/config');
const catalog = require('../lib/catalog');
const { isAdmin } = require('../lib/auth');

function publicPayment() {
  // أسماء الطرق بس — مفيش أرقام ولا عناوين بتظهر على الموقع
  return Object.keys(cfg.PAYMENT).map((k) => ({ method: k, label: cfg.PAYMENT[k].label }));
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const all = await catalog.readProducts();
      if (isAdmin(req)) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).json({ products: all, offer: { discount: cfg.FIRST_ORDER_DISCOUNT }, payment: publicPayment(), note: cfg.PAYMENT_NOTE });
      }
      res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=120');
      return res.status(200).json({ products: catalog.publicProducts(all), offer: { discount: cfg.FIRST_ORDER_DISCOUNT }, payment: publicPayment(), note: cfg.PAYMENT_NOTE });
    }

    if (req.method === 'POST') {
      if (!isAdmin(req)) return res.status(401).json({ error: 'مش مصرّح.' });
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const saved = await catalog.writeProducts(body.products);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ ok: true, products: saved });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'الطريقة دي مش مدعومة.' });
  } catch (err) {
    console.error('products', err);
    return res.status(500).json({ error: 'حصلت مشكلة في السيرفر، جرّب تاني.' });
  }
};
