'use strict';

/**
 * كل الإعدادات في مكان واحد.
 * عشان تحوّل الأوردرات من تليجرام لواتساب: غيّر CHANNEL لـ 'whatsapp'
 * وحدّد الرقم في WHATSAPP_NUMBER، وضيف متغيرات البيئة على Vercel.
 */
module.exports = {
  CHANNEL: process.env.ORDER_CHANNEL || 'telegram', // 'telegram' | 'whatsapp'

  TELEGRAM: {
    tokenEnv: 'TG_TOKEN',
    chatEnv: 'TG_CHAT',
    threadEnv: 'TG_THREAD'
  },

  WHATSAPP: {
    number: process.env.WHATSAPP_NUMBER || '' // مثال: 201011749057
  },

  FIRST_ORDER_DISCOUNT: 0.1,

  DATA_REPO: process.env.DATA_REPO || 'a7medgamy-blip/macramito',
  ORDERS_REPO: process.env.ORDERS_REPO || 'a7medgamy-blip/macramito-orders',
  BRANCH: process.env.DATA_BRANCH || 'main',

  PRODUCTS_PATH: 'data/products.json',
  ORDERS_PATH: 'data/orders.jsonl',
  IMAGES_DIR: 'img/products',

  MAX_QTY_PER_ITEM: 20,
  MAX_ITEMS: 30
};
