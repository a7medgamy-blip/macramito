/* مكرميتو — store core: products, cart, helpers. No build step. */
(function () {
  'use strict';

  var CART_KEY = 'mk_cart_v1';
  var CACHE_KEY = 'mk_products_v1';

  function num(n) {
    return (Math.round(Number(n) || 0)).toLocaleString('ar-EG');
  }

  // ملاحظة مهمة: في صفحة RTL، كتابة «ج.م ٨٥٠» بتظهر «٨٥٠ ج.م» — الرقم على اليمين ووراه العملة.
  // فالسطر ده مقصود بالشكل دا.
  function money(n) {
    return 'ج.م\u00A0' + num(n);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function qs(name) {
    return new URLSearchParams(location.search).get(name);
  }

  function api(path, opts) {
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (body) {
        if (!r.ok) {
          var err = new Error(body && body.error ? body.error : 'حصلت مشكلة، جرّب تاني.');
          err.status = r.status;
          err.body = body;
          throw err;
        }
        return body;
      });
    });
  }

  function getProducts(force) {
    if (!force && /[?&]fresh=1/.test(location.search)) force = true;
    if (!force) {
      try {
        var raw = sessionStorage.getItem(CACHE_KEY);
        if (raw) {
          var cached = JSON.parse(raw);
          if (cached && cached.at && Date.now() - cached.at < 60000) {
            window.MK.offer = cached.offer || window.MK.offer;
            window.MK.payment = cached.payment || window.MK.payment || [];
            window.MK.paymentNote = cached.paymentNote || window.MK.paymentNote || '';
            return Promise.resolve(cached.products);
          }
        }
      } catch (e) {}
    }
    return api('/api/products').then(function (body) {
      var products = (body.products || []).filter(function (p) { return !p.hidden; });
      var offer = body.offer || { discount: 0 };
      window.MK.offer = offer;
      window.MK.payment = body.payment || [];
      window.MK.paymentNote = body.note || '';
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), products: products, offer: offer, payment: window.MK.payment || [], paymentNote: window.MK.paymentNote || '' })); } catch (e) {}
      return products;
    });
  }

  /* ---------- cart ---------- */
  function readCart() {
    try {
      var raw = localStorage.getItem(CART_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter(function (i) { return i && i.id && i.qty > 0; }) : [];
    } catch (e) { return []; }
  }

  function writeCart(items) {
    try { localStorage.setItem(CART_KEY, JSON.stringify(items)); } catch (e) {}
    paintCount();
    document.dispatchEvent(new CustomEvent('cart:change', { detail: items }));
  }

  function addToCart(item) {
    var items = readCart();
    var key = [item.id, item.size || '', item.color || ''].join('|');
    var found = items.filter(function (i) { return [i.id, i.size || '', i.color || ''].join('|') === key; })[0];
    if (found) found.qty = Math.min(99, found.qty + (item.qty || 1));
    else items.push({
      id: item.id,
      name: item.name,
      price: Number(item.price) || 0,
      image: item.image || '',
      size: item.size || '',
      color: item.color || '',
      qty: Math.min(99, item.qty || 1)
    });
    writeCart(items);
  }

  function setQty(idx, qty) {
    var items = readCart();
    if (!items[idx]) return;
    qty = Math.max(0, Math.min(99, qty));
    if (qty === 0) items.splice(idx, 1);
    else items[idx].qty = qty;
    writeCart(items);
  }

  function removeItem(idx) {
    var items = readCart();
    items.splice(idx, 1);
    writeCart(items);
  }

  function clearCart() { writeCart([]); }

  function cartCount() {
    return readCart().reduce(function (n, i) { return n + (Number(i.qty) || 0); }, 0);
  }

  function cartSubtotal() {
    return readCart().reduce(function (n, i) { return n + (Number(i.price) || 0) * (Number(i.qty) || 0); }, 0);
  }

  function paintCount() {
    var n = cartCount();
    document.querySelectorAll('[data-cart-count]').forEach(function (el) {
      el.textContent = n;
      if (n > 0) el.removeAttribute('hidden'); else el.setAttribute('hidden', '');
    });
  }

  /* ---------- ui ---------- */
  var toastTimer;
  function toast(msg) {
    var el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    requestAnimationFrame(function () { el.classList.add('show'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  function productCard(p) {
    var img = p.images && p.images[0]
      ? '<img src="' + esc(p.images[0]) + '" alt="' + esc(p.name) + '" loading="lazy">'
      : '<div class="ph">صورة قريب</div>';
    var price = p.salePrice && p.salePrice < p.price
      ? '<span class="price">' + money(p.salePrice) + ' <s>' + money(p.price) + '</s></span>'
      : '<span class="price">' + money(p.price) + '</span>';
    var badge = p.salePrice && p.salePrice < p.price ? '<span class="badge">خصم</span>' : '';
    return '<a class="card" href="product.html?id=' + encodeURIComponent(p.id) + '">' +
      '<div class="thumb">' + img + badge + '</div>' +
      '<div class="body"><div class="name">' + esc(p.name) + '</div>' + price + '</div></a>';
  }

  window.MK = {
    money: money, num: num, esc: esc, qs: qs, api: api,
    getProducts: getProducts,
    cart: {
      read: readCart, add: addToCart, setQty: setQty, remove: removeItem,
      clear: clearCart, count: cartCount, subtotal: cartSubtotal
    },
    toast: toast, productCard: productCard, paintCount: paintCount
  };

  document.addEventListener('DOMContentLoaded', paintCount);
})();
