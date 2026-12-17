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

  FIRST_ORDER_DISCOUNT: 0,

  /**
   * اللي بيتبعت لتليجرام. الافتراضي: رقم الأوردر والإجمالي بس —
   * مفيش اسم ولا تليفون ولا عنوان ولا صورة تحويل (بيانات العملاء مكانها اللوحة).
   * لو حب يرجع التفاصيل: NOTIFY_FULL_DETAILS=true على السيرفر.
   */
  NOTIFY: {
    fullDetails: process.env.NOTIFY_FULL_DETAILS === 'true',
    sendReceipt: process.env.NOTIFY_SEND_RECEIPT === 'true'
  },

  /**
   * الدفع: أرقام المحافظ مش بتظهر على الموقع خالص.
   * العميل بيختار الطريقة، وإحنا بنبعتله البيانات على واتساب بعد الأوردر.
   * ↓↓ المكان الوحيد اللي تتحط فيه الأرقام: متغيرات البيئة على Vercel ↓↓
   *    VODAFONE_NUMBER  = رقم فودافون كاش
   *    INSTAPAY_ADDRESS = عنوان إنستاباي (IPN/رقم محفظة حسب اللي هيبعته)
   * لو الاتنين فاضيين، الموقع بيشتغل عادي وبيقول للعميل إن البيانات هتوصله على واتساب.
   */
  PAYMENT: {
    vodafone: {
      label: 'فودافون كاش',
      number: process.env.VODAFONE_NUMBER || ''
    },
    instapay: {
      label: 'إنستاباي',
      address: process.env.INSTAPAY_ADDRESS || ''
    }
  },

  PAYMENT_NOTE: 'بيانات المحفظة بنبعتها لك على واتساب أول ما الأوردر يتسجل.',

  DATA_REPO: process.env.DATA_REPO || 'a7medgamy-blip/macramito',
  ORDERS_REPO: process.env.ORDERS_REPO || 'a7medgamy-blip/macramito-orders',
  BRANCH: process.env.DATA_BRANCH || 'main',

  PRODUCTS_PATH: 'data/products.json',
  ORDERS_PATH: 'data/orders.jsonl',
  IMAGES_DIR: 'img/products',

  MAX_QTY_PER_ITEM: 20,
  MAX_ITEMS: 30
};
