import type { CategorySeed } from './types'

export const categories: CategorySeed[] = [
  {
    slug: 'clay',
    name: { en: 'Clay', bn: 'মাটির জিনিস' },
    description: {
      en: 'Pots, mugs, plates and lamps shaped from river clay and fired by village potters.',
      bn: 'নদীর মাটিতে গড়া আর গ্রামের কুমারদের পোড়ানো টব, মগ, প্লেট ও প্রদীপ।',
    },
    sort: 1,
  },
  {
    slug: 'clay-pots-planters',
    name: { en: 'Pots and planters', bn: 'টব ও গাছের পাত্র' },
    description: {
      en: 'Pots, planters and jars for plants and for storing.',
      bn: 'গাছ লাগানোর বা জিনিস রাখার টব ও পাত্র।',
    },
    parent: 'clay',
    sort: 1,
  },
  {
    slug: 'clay-tableware',
    name: { en: 'Tableware', bn: 'খাবারের পাত্র' },
    description: {
      en: 'Mugs, plates, bowls and coasters for the table.',
      bn: 'টেবিলের জন্য মগ, প্লেট, বাটি ও কোস্টার।',
    },
    parent: 'clay',
    sort: 2,
  },
  {
    slug: 'clay-lamps',
    name: { en: 'Lamps and diyas', bn: 'প্রদীপ ও দীপাধার' },
    description: {
      en: 'Oil lamps and diyas for festivals and quiet evenings.',
      bn: 'উৎসব আর শান্ত সন্ধ্যার জন্য মাটির প্রদীপ।',
    },
    parent: 'clay',
    sort: 3,
  },
  {
    slug: 'jute',
    name: { en: 'Jute', bn: 'পাটের জিনিস' },
    description: {
      en: 'Baskets, mats and bags woven from golden jute.',
      bn: 'সোনালি পাটে বোনা ঝুড়ি, মাদুর ও ব্যাগ।',
    },
    sort: 2,
  },
  {
    slug: 'jute-baskets',
    name: { en: 'Baskets and storage', bn: 'ঝুড়ি ও গোছানোর জিনিস' },
    description: {
      en: 'Woven baskets for storage and laundry.',
      bn: 'জিনিস গোছানোর জন্য হাতে বোনা ঝুড়ি।',
    },
    parent: 'jute',
    sort: 1,
  },
  {
    slug: 'jute-mats-runners',
    name: { en: 'Mats and runners', bn: 'মাদুর ও টেবিল রানার' },
    description: { en: 'Floor mats and table runners.', bn: 'মেঝের মাদুর আর টেবিলের রানার।' },
    parent: 'jute',
    sort: 2,
  },
  {
    slug: 'jute-bags-decor',
    name: { en: 'Bags and wall decor', bn: 'ব্যাগ ও দেয়ালের সাজ' },
    description: { en: 'Tote bags and wall hangings.', bn: 'টোট ব্যাগ আর দেয়ালে ঝোলানোর সাজ।' },
    parent: 'jute',
    sort: 3,
  },
  {
    slug: 'nakshi-kantha',
    name: { en: 'Nakshi kantha', bn: 'নকশি কাঁথা' },
    description: {
      en: 'Quilts, cushions and bags embroidered with running stitch.',
      bn: 'ফোঁড়ে ফোঁড়ে নকশা তোলা কাঁথা, কুশন ও ব্যাগ।',
    },
    sort: 3,
  },
  {
    slug: 'kantha-quilts',
    name: { en: 'Quilts and throws', bn: 'কাঁথা ও থ্রো' },
    description: {
      en: 'Throws, baby quilts and framed panels.',
      bn: 'থ্রো, শিশুর কাঁথা ও ফ্রেমে বাঁধানো কাঁথা।',
    },
    parent: 'nakshi-kantha',
    sort: 1,
  },
  {
    slug: 'kantha-cushions-bags',
    name: { en: 'Cushions, bags and runners', bn: 'কুশন, ব্যাগ ও রানার' },
    description: {
      en: 'Smaller kantha pieces for every day.',
      bn: 'প্রতিদিনের জন্য ছোট কাঁথার জিনিস।',
    },
    parent: 'nakshi-kantha',
    sort: 2,
  },
  {
    slug: 'gifts',
    name: { en: 'Gifts', bn: 'উপহার' },
    description: { en: 'Ready-to-give sets and hampers.', bn: 'উপহার দেওয়ার জন্য তৈরি সেট ও ঝুড়ি।' },
    sort: 4,
  },
]
