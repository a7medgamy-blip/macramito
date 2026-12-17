'use strict';

const crypto = require('crypto');

function adminPassword() {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) throw new Error('ADMIN_PASSWORD مش متظبط على السيرفر.');
  return pw;
}

/** توكن ثابت مشتق من باسورد الأدمن — مفيش جلسات محتاجة تخزين. */
function adminToken() {
  return crypto.createHmac('sha256', adminPassword()).update('macramito-admin-v1').digest('hex');
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function isAdmin(req) {
  const header = req.headers.authorization || '';
  const given = header.replace(/^Bearer\s+/i, '').trim();
  if (!given) return false;
  try {
    return safeEqual(given, adminToken());
  } catch (e) {
    return false;
  }
}

module.exports = { adminToken, isAdmin, safeEqual, adminPassword };
