import { BRAND } from './brand'
import type { Bilingual } from './types'

const p = (text: string) => `<p>${text}</p>`

const policy = (title: Bilingual, body: Bilingual) => ({
  en: `<h2>${title.en}</h2>${p(body.en)}`,
  bn: `<h2>${title.bn}</h2>${p(body.bn)}`,
})

/** Demo policies. They describe how this fictional shop works; nothing here is legal advice. */
export const policies = {
  returns: policy(
    { en: 'Returns', bn: 'ফেরত' },
    {
      en: 'This is a demo store, so nothing is really sold. In a real shop this page would explain how long customers have to return an item and who pays for the return.',
      bn: 'এটি একটি ডেমো দোকান, তাই এখানে আসলে কিছু বিক্রি হয় না। সত্যিকারের দোকানে এই পাতায় লেখা থাকত কতদিনের মধ্যে জিনিস ফেরত দেওয়া যাবে আর ফেরতের খরচ কে দেবে।',
    },
  ),
  shipping: policy(
    { en: 'Shipping', bn: 'ডেলিভারি' },
    {
      en: 'Inside Dhaka we show a flat rate of 80 taka and outside Dhaka 130 taka. Orders over 3,000 taka ship free. These numbers are demo settings.',
      bn: 'ঢাকার ভেতরে ডেলিভারি চার্জ ৮০ টাকা, ঢাকার বাইরে ১৩০ টাকা দেখানো হয়। ৩,০০০ টাকার বেশি অর্ডারে ডেলিভারি বিনামূল্যে। এই সংখ্যাগুলো ডেমো সেটিং।',
    },
  ),
  privacy: policy(
    { en: 'Privacy', bn: 'গোপনীয়তা' },
    {
      en: 'A demo store keeps only what it needs to show an order: a name, a phone number and an address. Use made-up details when you try it.',
      bn: 'ডেমো দোকান অর্ডার দেখানোর জন্য যতটুকু দরকার ততটুকুই রাখে: নাম, ফোন নম্বর আর ঠিকানা। চেষ্টা করার সময় বানানো তথ্য ব্যবহার করুন।',
    },
  ),
  terms: policy(
    { en: 'Terms', bn: 'শর্তাবলি' },
    {
      en: 'This site shows how a store can be built on the Haatbase API. Prices and products are samples.',
      bn: 'এই সাইট দেখায় হাটবেস এপিআই দিয়ে কীভাবে একটি দোকান বানানো যায়। দাম আর পণ্য নমুনা মাত্র।',
    },
  ),
}

const week = { open: '10:00', close: '19:00' } as const

/** Desired store settings. `build` in seed code turns this into a PATCH body. */
export const storeInfo = {
  tagline: { en: 'Clay, jute and kantha, made by hand.', bn: 'হাতে গড়া মাটি, পাট আর কাঁথা।' },
  description: {
    en: 'Mati & Moni is a demo brand of handmade home goods from Bangladesh: clay pots and mugs, jute baskets and mats, and nakshi kantha quilts and cushions. It exists to show what an outside vendor can build on Haatbase.',
    bn: 'মাটি ও মনি বাংলাদেশের হাতে গড়া ঘরের জিনিসের একটি ডেমো ব্র্যান্ড: মাটির টব ও মগ, পাটের ঝুড়ি ও মাদুর, আর নকশি কাঁথা ও কুশন। হাটবেসে বাইরের একজন বিক্রেতা কী বানাতে পারে তা দেখানোই এর উদ্দেশ্য।',
  },
  announcement: {
    en: 'Demo store: nothing here is for sale. Cash on delivery with a WhatsApp code.',
    bn: 'ডেমো দোকান: এখানে কিছু বিক্রি হয় না। ক্যাশ অন ডেলিভারি, হোয়াটসঅ্যাপে কোড।',
  },
  contact: {
    email: 'hello@matiandmoni.example',
    phone: BRAND.phone,
    whatsapp: BRAND.whatsapp,
    address: BRAND.address,
    mapsUrl: null,
  },
  businessHours: { sat: week, sun: week, mon: week, tue: week, wed: week, thu: week, fri: null },
  social: {
    facebook: 'https://www.facebook.com/matiandmoni.demo',
    instagram: 'https://www.instagram.com/matiandmoni.demo',
    tiktok: null,
    youtube: null,
    x: null,
  },
  theme: { primaryColor: '#a8431f', accentColor: '#2c3a8c' },
  seo: {
    title: 'Mati & Moni | Handmade clay, jute and nakshi kantha',
    description:
      'Handmade clay, jute and nakshi kantha home goods from Bangladesh. A demo store built on Haatbase.',
  },
  checkout: {
    codEnabled: true,
    codConfirmation: 'whatsapp_otp' as const,
    reservationExpiryMinutes: 30,
  },
  locales: ['en', 'bn'],
}

export type PageSeed = {
  slug: string
  sort: number
  title: Bilingual
  body: Bilingual
  seoDescription: string
}

export const pages: PageSeed[] = [
  {
    slug: 'about',
    sort: 1,
    title: { en: 'About Mati & Moni', bn: 'মাটি ও মনি সম্পর্কে' },
    body: {
      en: `${p('Mati & Moni is a made-up brand. We imagine a small studio that sells what village potters, jute weavers and kantha embroiderers make.')}${p('The shop is a demo. It shows how a vendor can build a storefront and a store admin on the Haatbase API, and every product, price and address on it is a sample.')}`,
      bn: `${p('মাটি ও মনি একটি কাল্পনিক ব্র্যান্ড। আমরা কল্পনা করি একটি ছোট স্টুডিও, যেটি গ্রামের কুমার, পাটের তাঁতি আর কাঁথার শিল্পীদের তৈরি জিনিস বিক্রি করে।')}${p('দোকানটি একটি ডেমো। এতে দেখানো হয়েছে হাটবেস এপিআই দিয়ে একজন বিক্রেতা কীভাবে স্টোরফ্রন্ট আর স্টোর অ্যাডমিন বানাতে পারেন। এখানকার সব পণ্য, দাম আর ঠিকানা নমুনা।')}`,
    },
    seoDescription: 'About Mati & Moni, a demo brand of handmade clay, jute and kantha goods.',
  },
  {
    slug: 'faq',
    sort: 2,
    title: { en: 'Questions and answers', bn: 'প্রশ্ন ও উত্তর' },
    body: {
      en: `<h2>How do I pay?</h2>${p('With cash on delivery. We send a code to your WhatsApp to confirm the order.')}<h2>How long does delivery take?</h2>${p('In this demo, 1 to 3 days inside Dhaka and 3 to 5 days outside.')}<h2>Is this a real shop?</h2>${p('No. It is a demo store built on the Haatbase API.')}`,
      bn: `<h2>দাম কীভাবে দেব?</h2>${p('ক্যাশ অন ডেলিভারিতে। অর্ডার নিশ্চিত করতে আপনার হোয়াটসঅ্যাপে একটি কোড পাঠানো হয়।')}<h2>ডেলিভারি পেতে কতদিন লাগে?</h2>${p('এই ডেমোতে ঢাকার ভেতরে ১ থেকে ৩ দিন, বাইরে ৩ থেকে ৫ দিন।')}<h2>এটা কি সত্যিকারের দোকান?</h2>${p('না। এটি হাটবেস এপিআই দিয়ে বানানো একটি ডেমো দোকান।')}`,
    },
    seoDescription: 'Answers about payment and delivery at the Mati & Moni demo store.',
  },
]

export const shipping = {
  zones: [
    {
      name: 'Inside Dhaka',
      regions: ['district:dhaka'],
      sort: 1,
      rate: {
        name: 'Standard delivery',
        amount: 8000,
        freeOverSubtotal: 300000,
        estimatedDaysMin: 1,
        estimatedDaysMax: 3,
      },
    },
    {
      name: 'Outside Dhaka',
      regions: [] as string[],
      sort: 2,
      rate: {
        name: 'Courier delivery',
        amount: 13000,
        freeOverSubtotal: 300000,
        estimatedDaysMin: 3,
        estimatedDaysMax: 5,
      },
    },
  ],
}

export const coupons = [
  {
    code: 'WELCOME10',
    type: 'percentage' as const,
    value: 1000,
    minSubtotal: 100000,
    maxDiscount: 50000,
  },
]
