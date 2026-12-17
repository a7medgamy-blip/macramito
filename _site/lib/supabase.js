'use strict';

/**
 * كل التخزين بيمشي على دوال RPC في Supabase (schema mkto).
 * المفتاح المستخدم هو الـ publishable (آمن للعرض) — الجداول نفسها RLS مقفول
 * ومفيش أي صلاحية مباشرة عليه، فالوصول كله من الدوال اللي بتتحقق من التوكن.
 */
function cfgEnv() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL / SUPABASE_ANON_KEY مش متظبطين.');
  return { url: url.replace(/\/$/, ''), key };
}

async function rpc(fn, args) {
  const { url, key } = cfgEnv();
  const res = await fetch(url + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(args || {})
  });
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : null;
  } catch (e) {
    body = text;
  }
  if (!res.ok) {
    const msg = (body && (body.message || body.hint)) || ('supabase ' + res.status);
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return body;
}

function createOrder(payload, uploadToken) {
  return rpc('mkto_create_order', { p: payload, p_token: uploadToken });
}

function attachReceipt(orderId, uploadToken, mime, base64, bytes) {
  return rpc('mkto_attach_receipt', {
    p_order: orderId,
    p_token: uploadToken,
    p_mime: mime || 'image/jpeg',
    p_b64: base64,
    p_bytes: bytes || 0
  });
}

function adminOrders(token) {
  return rpc('mkto_admin_orders', { p_token: token });
}

function adminDecision(token, orderId, status) {
  return rpc('mkto_admin_decision', { p_token: token, p_order: orderId, p_status: status });
}

function adminReceipt(token, orderId) {
  return rpc('mkto_admin_receipt', { p_token: token, p_order: orderId });
}

function cleanup() {
  return rpc('mkto_cleanup', {});
}

module.exports = { rpc, createOrder, attachReceipt, adminOrders, adminDecision, adminReceipt, cleanup };
