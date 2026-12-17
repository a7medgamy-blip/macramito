'use strict';

const cfg = require('./config');
const gh = require('./github');

const ALLOWED_IMAGE_HOSTS = ['raw.githubusercontent.com', 'macramito.vercel.app', 'macramito-preview.vercel.app'];

function str(v, max) {
  return String(v == null ? '' : v).trim().slice(0, max);
}

function list(v, maxItems, maxLen) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => str(x, maxLen)).filter(Boolean).slice(0, maxItems);
}

function normalizeProduct(raw, index) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const id = str(p.id, 40).replace(/[^a-zA-Z0-9_-]/g, '') || 'p' + (index + 1) + Date.now().toString(36).slice(-4);
  const price = Math.max(0, Math.round(Number(p.price) || 0));
  let salePrice = Math.max(0, Math.round(Number(p.salePrice) || 0));
  if (salePrice >= price) salePrice = 0;
  const images = (Array.isArray(p.images) ? p.images : [])
    .map((u) => str(u, 500))
    .filter((u) => {
      try {
        const url = new URL(u);
        return url.protocol === 'https:' && ALLOWED_IMAGE_HOSTS.includes(url.hostname);
      } catch (e) {
        return false;
      }
    })
    .slice(0, 8);

  return {
    id,
    name: str(p.name, 120) || 'منتج بدون اسم',
    price,
    salePrice,
    category: str(p.category, 60),
    desc: str(p.desc, 1500),
    sizes: list(p.sizes, 10, 30),
    colors: list(p.colors, 10, 30),
    images,
    hidden: !!p.hidden
  };
}

async function readProducts() {
  const file = await gh.getFile(cfg.DATA_REPO, cfg.PRODUCTS_PATH);
  if (!file.text) return [];
  let parsed;
  try {
    parsed = JSON.parse(file.text);
  } catch (e) {
    return [];
  }
  const list = Array.isArray(parsed) ? parsed : parsed.products;
  if (!Array.isArray(list)) return [];
  return list.map(normalizeProduct);
}

async function writeProducts(products) {
  const clean = (Array.isArray(products) ? products : []).slice(0, 200).map(normalizeProduct);
  const payload = { updatedAt: new Date().toISOString(), products: clean };
  await gh.putFile(cfg.DATA_REPO, cfg.PRODUCTS_PATH, JSON.stringify(payload, null, 2), 'تحديث المنتجات من لوحة التحكم');
  return clean;
}

function publicProducts(products) {
  return products
    .filter((p) => !p.hidden && p.price > 0)
    .map((p) => ({
      id: p.id,
      name: p.name,
      price: p.price,
      salePrice: p.salePrice,
      category: p.category,
      desc: p.desc,
      sizes: p.sizes,
      colors: p.colors,
      images: p.images
    }));
}

module.exports = { readProducts, writeProducts, publicProducts, normalizeProduct };
