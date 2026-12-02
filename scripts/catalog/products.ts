import type { ProductSeed } from './types'

/** Taka to paisa. */
const tk = (taka: number) => taka * 100

const HAND = ' Made by hand, so each piece differs a little.'
const HAND_BN = ' হাতে তৈরি, তাই প্রতিটি জিনিস একটু আলাদা।'

export const products: ProductSeed[] = [
  // ---------------------------------------------------------------- clay
  {
    slug: 'terracotta-planter-pot',
    title: { en: 'Terracotta planter pot', bn: 'টেরাকোটা গাছের টব' },
    description: {
      en:
        'A round terracotta pot with a stitched-pattern band and a drainage hole. Good for herbs, money plants and succulents.' +
        HAND,
      bn:
        'সেলাইয়ের নকশা আঁকা পাড় আর পানি বেরোনোর ফুটোসহ গোল টেরাকোটা টব। তুলসী, মানিপ্ল্যান্ট বা ছোট গাছের জন্য ভালো।' +
        HAND_BN,
    },
    categories: ['clay-pots-planters'],
    tags: ['clay', 'planter', 'garden'],
    price: tk(450),
    weightGrams: 900,
    stock: 20,
    sku: 'MM-POT',
    options: [{ name: 'Size', values: ['Small', 'Medium', 'Large'] }],
    variant: ([size]) =>
      size === 'Small'
        ? { price: tk(450), stock: 24, weightGrams: 700 }
        : size === 'Medium'
          ? { price: tk(680), stock: 15, weightGrams: 1400 }
          : { price: tk(950), compareAtPrice: tk(1100), stock: 4, weightGrams: 2600 },
    images: [
      { shape: 'pot', palette: 'terracotta' },
      { shape: 'pot', palette: 'terracotta', view: 1 },
    ],
    seo: {
      title: 'Terracotta planter pot, handmade in Bangladesh',
      description:
        'A round terracotta planter with a stitched band, in three sizes. Made by hand from river clay.',
    },
  },
  {
    slug: 'black-clay-bud-vase',
    title: { en: 'Black clay bud vase', bn: 'কালো মাটির ফুলদানি' },
    description: {
      en:
        'A slim vase of burnished black clay with a gold-toned band. Holds a few stems or dried grasses.' +
        HAND,
      bn:
        'পালিশ করা কালো মাটির সরু ফুলদানি, গায়ে সোনালি পাড়। কয়েকটি ফুল বা শুকনো ঘাস রাখার জন্য।' +
        HAND_BN,
    },
    categories: ['clay-pots-planters'],
    tags: ['clay', 'vase', 'decor'],
    price: tk(820),
    compareAtPrice: tk(980),
    weightGrams: 650,
    stock: 14,
    sku: 'MM-VASE',
    images: [
      { shape: 'vase', palette: 'blackclay' },
      { shape: 'vase', palette: 'blackclay', view: 2 },
    ],
    seo: {
      title: 'Black clay bud vase',
      description: 'A slim burnished black clay vase for a few stems or dried grasses.',
    },
  },
  {
    slug: 'handmade-clay-mug',
    title: { en: 'Handmade clay mug', bn: 'হাতে গড়া মাটির মগ' },
    description: {
      en:
        'A sturdy clay mug that keeps tea warm and feels good in the hand. Holds about 300 ml.' +
        HAND,
      bn: 'মজবুত মাটির মগ, চা গরম রাখে আর হাতে ধরতে আরাম। ধারণক্ষমতা প্রায় ৩০০ মিলি।' + HAND_BN,
    },
    categories: ['clay-tableware'],
    tags: ['clay', 'mug', 'kitchen'],
    price: tk(350),
    weightGrams: 380,
    stock: 30,
    lowStockThreshold: 5,
    sku: 'MM-MUG',
    options: [{ name: 'Colour', values: ['Terracotta', 'Indigo glaze'] }],
    variant: ([colour]) =>
      colour === 'Terracotta'
        ? { price: tk(350), stock: 3, weightGrams: 380 }
        : { price: tk(390), stock: 22, weightGrams: 390 },
    images: [
      { shape: 'mug', palette: 'terracotta' },
      { shape: 'mug', palette: 'glaze', view: 1 },
    ],
    seo: {
      title: 'Handmade clay mug, 300 ml',
      description: 'A sturdy hand-shaped clay mug in terracotta or indigo glaze.',
    },
  },
  {
    slug: 'clay-dinner-plate',
    title: { en: 'Clay dinner plate', bn: 'মাটির খাবার প্লেট' },
    description: {
      en:
        'A wide, shallow plate with a stitched ring on the rim. Dishwasher is not advised; wash by hand.' +
        HAND,
      bn: 'চওড়া ও অগভীর প্লেট, কিনারায় সেলাইয়ের মতো নকশা। হাতে ধোয়াই ভালো।' + HAND_BN,
    },
    categories: ['clay-tableware'],
    tags: ['clay', 'plate', 'kitchen'],
    price: tk(520),
    weightGrams: 750,
    stock: 18,
    sku: 'MM-PLATE',
    options: [{ name: 'Size', values: ['Dinner', 'Side'] }],
    variant: ([size]) =>
      size === 'Dinner'
        ? { price: tk(520), stock: 18, weightGrams: 750 }
        : { price: tk(380), stock: 25, weightGrams: 480 },
    images: [
      { shape: 'plate', palette: 'sage' },
      { shape: 'plate', palette: 'sage', view: 1 },
    ],
    seo: {
      title: 'Clay dinner plate',
      description: 'A wide handmade clay plate with a stitched ring, in dinner and side sizes.',
    },
  },
  {
    slug: 'clay-curry-bowl',
    title: { en: 'Clay curry bowl', bn: 'মাটির তরকারির বাটি' },
    description: {
      en:
        'A deep bowl for curry, dal or rice. The unglazed outside keeps its earthy colour.' + HAND,
      bn:
        'তরকারি, ডাল বা ভাতের জন্য গভীর বাটি। বাইরের দিকে গ্লেজ নেই, তাই মাটির রঙ ঠিক থাকে।' +
        HAND_BN,
    },
    categories: ['clay-tableware'],
    tags: ['clay', 'bowl', 'kitchen'],
    price: tk(420),
    weightGrams: 520,
    stock: 26,
    sku: 'MM-BOWL',
    images: [
      { shape: 'bowl', palette: 'rust' },
      { shape: 'bowl', palette: 'rust', view: 2 },
    ],
    seo: {
      title: 'Clay curry bowl',
      description: 'A deep handmade clay bowl for curry, dal or rice.',
    },
  },
  {
    slug: 'diya-set-of-6',
    title: { en: 'Clay diya, set of 6', bn: 'মাটির প্রদীপ, ৬টির সেট' },
    description: {
      en: 'Six small clay diyas for festivals, prayers and evenings. Use with oil and a cotton wick.',
      bn: 'উৎসব, পূজা বা সন্ধ্যার জন্য মাটির ছোট ছয়টি প্রদীপ। তেল আর সুতোর সলতে দিয়ে জ্বালান।',
    },
    categories: ['clay-lamps'],
    tags: ['clay', 'diya', 'festival', 'gift'],
    price: tk(300),
    weightGrams: 420,
    stock: 80,
    sku: 'MM-DIYA6',
    images: [
      { shape: 'diya', palette: 'rust' },
      { shape: 'diya', palette: 'rust', view: 2 },
    ],
    seo: {
      title: 'Clay diya, set of 6',
      description: 'Six small handmade clay diyas for festivals and quiet evenings.',
    },
  },
  {
    slug: 'clay-water-jar',
    title: { en: 'Clay water jar with lid', bn: 'ঢাকনাসহ মাটির পানির জার' },
    description: {
      en:
        'A lidded clay jar for drinking water. Clay keeps water pleasantly cool. Holds about 3 litres.' +
        HAND,
      bn:
        'ঢাকনা দেওয়া মাটির পানির জার। মাটির পাত্রে পানি আরামদায়ক ঠান্ডা থাকে। ধারণক্ষমতা প্রায় ৩ লিটার।' +
        HAND_BN,
    },
    categories: ['clay-pots-planters'],
    tags: ['clay', 'jar', 'kitchen'],
    price: tk(1250),
    compareAtPrice: tk(1500),
    weightGrams: 2200,
    stock: 4,
    lowStockThreshold: 5,
    sku: 'MM-JAR',
    images: [
      { shape: 'jar', palette: 'terracotta' },
      { shape: 'jar', palette: 'terracotta', view: 1 },
    ],
    seo: {
      title: 'Clay water jar with lid, 3 litres',
      description: 'A lidded handmade clay jar for drinking water.',
    },
  },
  {
    slug: 'glazed-planter',
    title: { en: 'Indigo glazed planter', bn: 'নীল গ্লেজ করা টব' },
    description: {
      en: 'A tapered planter with a deep indigo glaze and a matching saucer.' + HAND,
      bn: 'গাঢ় নীল গ্লেজ করা সরু-হয়ে-আসা টব, সঙ্গে মানানসই পিরিচ।' + HAND_BN,
    },
    categories: ['clay-pots-planters'],
    tags: ['clay', 'planter', 'glazed'],
    price: tk(780),
    weightGrams: 1100,
    stock: 12,
    sku: 'MM-PLANTER',
    options: [{ name: 'Size', values: ['Small', 'Large'] }],
    variant: ([size]) =>
      size === 'Small'
        ? { price: tk(780), stock: 12, weightGrams: 1100 }
        : { price: tk(1150), stock: 7, weightGrams: 1900 },
    images: [
      { shape: 'planter', palette: 'glaze' },
      { shape: 'planter', palette: 'glaze', view: 1 },
    ],
    seo: {
      title: 'Indigo glazed planter with saucer',
      description: 'A tapered clay planter with a deep indigo glaze and a saucer.',
    },
  },
  {
    slug: 'clay-coaster-set',
    title: { en: 'Clay coaster set of 4', bn: 'মাটির কোস্টার, ৪টির সেট' },
    description: {
      en: 'Four round clay coasters in black clay with a stitched ring.' + HAND,
      bn: 'কালো মাটির গোল চারটি কোস্টার, গায়ে সেলাইয়ের মতো বৃত্ত।' + HAND_BN,
    },
    categories: ['clay-tableware'],
    tags: ['clay', 'coaster', 'gift'],
    price: tk(480),
    weightGrams: 600,
    stock: 40,
    sku: 'MM-COASTER',
    images: [
      { shape: 'coasters', palette: 'blackclay' },
      { shape: 'coasters', palette: 'blackclay', view: 2 },
    ],
    seo: {
      title: 'Clay coaster set of 4',
      description: 'Four round black clay coasters with a stitched ring.',
    },
  },
  {
    slug: 'large-black-clay-lamp',
    title: { en: 'Large black clay oil lamp', bn: 'বড় কালো মাটির তেলের প্রদীপ' },
    description: {
      en: 'A wide black clay oil lamp with a long spout for the wick. Currently sold out; the next batch is being fired.',
      bn: 'সলতের জন্য লম্বা মুখওয়ালা চওড়া কালো মাটির প্রদীপ। এখন স্টকে নেই, পরের ব্যাচ পোড়ানো হচ্ছে।',
    },
    categories: ['clay-lamps'],
    tags: ['clay', 'diya', 'lamp'],
    price: tk(650),
    weightGrams: 800,
    stock: 0,
    sku: 'MM-LAMP',
    images: [
      { shape: 'diya', palette: 'blackclay' },
      { shape: 'diya', palette: 'blackclay', view: 1 },
    ],
    seo: {
      title: 'Large black clay oil lamp',
      description: 'A wide black clay oil lamp with a long spout. Sold out for now.',
    },
  },

  // ---------------------------------------------------------------- jute
  {
    slug: 'jute-storage-basket',
    title: { en: 'Jute storage basket', bn: 'পাটের স্টোরেজ ঝুড়ি' },
    description: {
      en: 'A sturdy woven basket with two handles, for toys, blankets or magazines.' + HAND,
      bn: 'দুই হাতলওয়ালা মজবুত বোনা ঝুড়ি, খেলনা, কম্বল বা পত্রিকা রাখার জন্য।' + HAND_BN,
    },
    categories: ['jute-baskets'],
    tags: ['jute', 'basket', 'storage'],
    price: tk(650),
    weightGrams: 500,
    stock: 20,
    sku: 'MM-BASKET',
    options: [{ name: 'Size', values: ['Small', 'Medium', 'Large'] }],
    variant: ([size]) =>
      size === 'Small'
        ? { price: tk(650), stock: 20, weightGrams: 500 }
        : size === 'Medium'
          ? { price: tk(890), stock: 16, weightGrams: 800 }
          : { price: tk(1190), compareAtPrice: tk(1390), stock: 9, weightGrams: 1200 },
    images: [
      { shape: 'basket', palette: 'jute' },
      { shape: 'basket', palette: 'jute', view: 1 },
    ],
    seo: {
      title: 'Jute storage basket with handles',
      description: 'A sturdy handwoven jute basket in three sizes.',
    },
  },
  {
    slug: 'round-jute-mat',
    title: { en: 'Round jute mat', bn: 'পাটের গোল মাদুর' },
    description: {
      en:
        'A flat-woven round mat in natural jute with indigo rings. Good under a chair or by the door.' +
        HAND,
      bn:
        'প্রাকৃতিক পাটের গোল মাদুর, নীল পাড় বসানো। চেয়ারের নিচে বা দরজার পাশে বিছানোর জন্য।' + HAND_BN,
    },
    categories: ['jute-mats-runners'],
    tags: ['jute', 'mat', 'rug'],
    price: tk(750),
    weightGrams: 900,
    stock: 15,
    sku: 'MM-MAT',
    options: [{ name: 'Size', values: ['60 cm', '90 cm', '120 cm'] }],
    variant: ([size]) =>
      size === '60 cm'
        ? { price: tk(750), stock: 15, weightGrams: 900 }
        : size === '90 cm'
          ? { price: tk(1250), compareAtPrice: tk(1450), stock: 10, weightGrams: 1700 }
          : { price: tk(1890), stock: 2, weightGrams: 2800 },
    images: [
      { shape: 'mat', palette: 'jutedark' },
      { shape: 'mat', palette: 'jute', view: 1 },
    ],
    seo: {
      title: 'Round jute mat in three sizes',
      description: 'A flat-woven round jute mat with indigo rings, 60, 90 or 120 cm.',
    },
  },
  {
    slug: 'jute-tote-bag',
    title: { en: 'Jute tote bag', bn: 'পাটের টোট ব্যাগ' },
    description: {
      en: 'A roomy tote with a stitched band at the top. Fits a laptop and groceries.' + HAND,
      bn: 'ওপরে সেলাইয়ের পাড় দেওয়া প্রশস্ত টোট ব্যাগ। ল্যাপটপ আর বাজারের জিনিস দুটোই ধরে।' + HAND_BN,
    },
    categories: ['jute-bags-decor'],
    tags: ['jute', 'bag'],
    price: tk(890),
    weightGrams: 450,
    stock: 25,
    sku: 'MM-JTOTE',
    options: [{ name: 'Colour', values: ['Natural', 'Indigo'] }],
    variant: ([colour]) =>
      colour === 'Natural'
        ? { price: tk(890), stock: 25, weightGrams: 450 }
        : { price: tk(950), stock: 11, weightGrams: 450 },
    images: [
      { shape: 'bag', palette: 'jutedark' },
      { shape: 'bag', palette: 'jute', view: 1 },
    ],
    seo: {
      title: 'Jute tote bag',
      description: 'A roomy handwoven jute tote with a stitched band, in natural or indigo.',
    },
  },
  {
    slug: 'jute-table-runner',
    title: { en: 'Jute table runner', bn: 'পাটের টেবিল রানার' },
    description: {
      en: 'A long runner in jute with diamond motifs and a fringed edge. About 150 cm long.' + HAND,
      bn: 'পাটের লম্বা রানার, হীরার নকশা আর ঝালর দেওয়া কিনারা। লম্বায় প্রায় ১৫০ সেমি।' + HAND_BN,
    },
    categories: ['jute-mats-runners'],
    tags: ['jute', 'runner', 'table'],
    price: tk(980),
    weightGrams: 400,
    stock: 18,
    sku: 'MM-JRUN',
    images: [
      { shape: 'runner', palette: 'jute' },
      { shape: 'runner', palette: 'jute', view: 2 },
    ],
    seo: {
      title: 'Jute table runner with diamond motifs',
      description: 'A 150 cm jute runner with diamond motifs and a fringed edge.',
    },
  },
  {
    slug: 'jute-wall-hanging',
    title: { en: 'Jute wall hanging', bn: 'পাটের ওয়াল হ্যাঙ্গিং' },
    description: {
      en: 'Strands of jute knotted onto a wooden rod, with a woven triangle at the centre.' + HAND,
      bn: 'কাঠের দণ্ডে বাঁধা পাটের সুতো, মাঝখানে বোনা তিনকোনা নকশা।' + HAND_BN,
    },
    categories: ['jute-bags-decor'],
    tags: ['jute', 'wall', 'decor'],
    price: tk(1450),
    weightGrams: 600,
    stock: 8,
    sku: 'MM-HANG',
    images: [
      { shape: 'wallhanging', palette: 'jute' },
      { shape: 'wallhanging', palette: 'jutedark', view: 2 },
    ],
    seo: {
      title: 'Jute wall hanging',
      description: 'Knotted jute strands on a wooden rod with a woven triangle.',
    },
  },
  {
    slug: 'jute-laundry-basket',
    title: { en: 'Jute laundry basket', bn: 'পাটের কাপড় রাখার ঝুড়ি' },
    description: {
      en: 'A tall basket with a wide opening, big enough for a week of laundry.' + HAND,
      bn: 'চওড়া মুখের উঁচু ঝুড়ি, এক সপ্তাহের কাপড় ধরার মতো বড়।' + HAND_BN,
    },
    categories: ['jute-baskets'],
    tags: ['jute', 'basket', 'laundry'],
    price: tk(1650),
    weightGrams: 1500,
    stock: 3,
    lowStockThreshold: 5,
    sku: 'MM-LAUNDRY',
    images: [
      { shape: 'basket', palette: 'jutedark' },
      { shape: 'basket', palette: 'jutedark', view: 2 },
    ],
    seo: {
      title: 'Jute laundry basket',
      description: 'A tall handwoven jute laundry basket with a wide opening.',
    },
  },

  // ------------------------------------------------------- nakshi kantha
  {
    slug: 'nakshi-kantha-throw',
    title: { en: 'Nakshi kantha throw', bn: 'নকশি কাঁথা থ্রো' },
    description: {
      en:
        'A cotton throw embroidered in rows of running stitch around a central lotus. Light enough for a warm evening.' +
        HAND,
      bn:
        'সুতির থ্রো, মাঝখানে পদ্মের নকশা আর চারপাশে সারি সারি ফোঁড়। গরমের সন্ধ্যার জন্য হালকা।' + HAND_BN,
    },
    categories: ['kantha-quilts'],
    tags: ['kantha', 'quilt', 'throw'],
    price: tk(3200),
    compareAtPrice: tk(3800),
    weightGrams: 1200,
    stock: 6,
    sku: 'MM-THROW',
    options: [{ name: 'Size', values: ['Single', 'Double'] }],
    variant: ([size]) =>
      size === 'Single'
        ? { price: tk(3200), compareAtPrice: tk(3800), stock: 6, weightGrams: 1200 }
        : { price: tk(4800), stock: 3, weightGrams: 1900 },
    images: [
      { shape: 'quilt', palette: 'rose' },
      { shape: 'quilt', palette: 'rose', view: 2 },
    ],
    seo: {
      title: 'Nakshi kantha throw, hand embroidered',
      description: 'A cotton kantha throw with a central lotus and rows of running stitch.',
    },
  },
  {
    slug: 'kantha-cushion-cover',
    title: { en: 'Kantha cushion cover', bn: 'কাঁথা সেলাইয়ের কুশন কভার' },
    description: {
      en:
        'A 40 cm cushion cover with a hand-stitched flower and a zip at the back. Cover only, no insert.' +
        HAND,
      bn: '৪০ সেমি কুশন কভার, হাতে সেলাই করা ফুল আর পেছনে চেইন। শুধু কভার, ভেতরের কুশন নেই।' + HAND_BN,
    },
    categories: ['kantha-cushions-bags'],
    tags: ['kantha', 'cushion'],
    price: tk(650),
    weightGrams: 180,
    stock: 30,
    sku: 'MM-CUSHION',
    options: [{ name: 'Colour', values: ['Indigo', 'Rose', 'Saffron', 'Olive'] }],
    variant: ([colour]) => ({
      price: tk(650),
      stock: colour === 'Olive' ? 0 : colour === 'Saffron' ? 4 : 16,
      weightGrams: 180,
    }),
    images: [
      { shape: 'cushion', palette: 'indigo' },
      { shape: 'cushion', palette: 'rose', view: 1 },
      { shape: 'cushion', palette: 'saffron', view: 2 },
    ],
    seo: {
      title: 'Kantha cushion cover, 40 cm',
      description: 'A hand-stitched kantha cushion cover with a zip, in four colours.',
    },
  },
  {
    slug: 'kantha-tote-bag',
    title: { en: 'Nakshi kantha tote bag', bn: 'নকশি কাঁথার টোট ব্যাগ' },
    description: {
      en: 'A cotton tote with a kantha-stitched diamond on the front and a pocket inside.' + HAND,
      bn: 'সামনে কাঁথা-সেলাইয়ের হীরার নকশা আর ভেতরে পকেটওয়ালা সুতির টোট ব্যাগ।' + HAND_BN,
    },
    categories: ['kantha-cushions-bags'],
    tags: ['kantha', 'bag'],
    price: tk(1150),
    weightGrams: 320,
    stock: 14,
    sku: 'MM-KTOTE',
    images: [
      { shape: 'bag', palette: 'indigo' },
      { shape: 'bag', palette: 'indigo', view: 2 },
    ],
    seo: {
      title: 'Nakshi kantha tote bag',
      description: 'A cotton tote with a hand-stitched kantha diamond and an inside pocket.',
    },
  },
  {
    slug: 'kantha-table-runner',
    title: { en: 'Kantha table runner', bn: 'নকশি কাঁথার টেবিল রানার' },
    description: {
      en: 'A 150 cm runner with kantha stitching in rose and indigo and a knotted fringe.' + HAND,
      bn: '১৫০ সেমি রানার, গোলাপি ও নীল সুতোয় কাঁথার ফোঁড় আর গিঁট দেওয়া ঝালর।' + HAND_BN,
    },
    categories: ['kantha-cushions-bags'],
    tags: ['kantha', 'runner', 'table'],
    price: tk(1350),
    weightGrams: 380,
    stock: 10,
    sku: 'MM-KRUN',
    images: [
      { shape: 'runner', palette: 'rose' },
      { shape: 'runner', palette: 'indigo', view: 1 },
    ],
    seo: {
      title: 'Kantha table runner, 150 cm',
      description: 'A hand-stitched kantha runner in rose and indigo with a knotted fringe.',
    },
  },
  {
    slug: 'kantha-baby-quilt',
    title: { en: 'Kantha baby quilt', bn: 'শিশুর নকশি কাঁথা' },
    description: {
      en:
        'A soft, small quilt made from layers of washed cotton, stitched in warm saffron. About 100 x 80 cm.' +
        HAND,
      bn:
        'ধোয়া সুতির কয়েক স্তরে বানানো নরম ছোট কাঁথা, উষ্ণ জাফরান রঙের ফোঁড়। প্রায় ১০০ x ৮০ সেমি।' +
        HAND_BN,
    },
    categories: ['kantha-quilts'],
    tags: ['kantha', 'quilt', 'baby', 'gift'],
    price: tk(2400),
    weightGrams: 700,
    stock: 9,
    sku: 'MM-BABY',
    images: [
      { shape: 'quilt', palette: 'saffron' },
      { shape: 'quilt', palette: 'saffron', view: 1 },
    ],
    seo: {
      title: 'Kantha baby quilt',
      description: 'A soft hand-stitched cotton kantha quilt for a baby, about 100 x 80 cm.',
    },
  },
  {
    slug: 'kantha-framed-panel',
    title: { en: 'Framed kantha panel', bn: 'ফ্রেমে বাঁধানো নকশি কাঁথা' },
    description: {
      en:
        'A small kantha panel in an olive-dyed cloth, framed in wood and ready to hang. About 40 x 40 cm.' +
        HAND,
      bn:
        'জলপাই রঙে রাঙানো কাপড়ে ছোট নকশি কাঁথা, কাঠের ফ্রেমে বাঁধানো, ঝোলানোর জন্য তৈরি। প্রায় ৪০ x ৪০ সেমি।' +
        HAND_BN,
    },
    categories: ['kantha-quilts'],
    tags: ['kantha', 'wall', 'decor'],
    price: tk(2800),
    compareAtPrice: tk(3200),
    weightGrams: 900,
    stock: 5,
    sku: 'MM-PANEL',
    images: [
      { shape: 'quilt', palette: 'olive' },
      { shape: 'quilt', palette: 'olive', view: 2 },
    ],
    seo: {
      title: 'Framed kantha panel, 40 cm',
      description: 'A small framed kantha panel on olive-dyed cloth, ready to hang.',
    },
  },

  // --------------------------------------------------------------- gifts
  {
    slug: 'mati-and-moni-gift-hamper',
    title: { en: 'Mati & Moni gift hamper', bn: 'মাটি ও মনি উপহার ঝুড়ি' },
    description: {
      en: 'A jute basket holding a clay mug, a set of six diyas and a kantha coaster. Wrapped and ready to give.',
      bn: 'পাটের ঝুড়িতে একটি মাটির মগ, ছয়টি প্রদীপের সেট আর একটি কাঁথার কোস্টার। মোড়ানো, উপহারের জন্য তৈরি।',
    },
    categories: ['gifts'],
    tags: ['gift', 'hamper'],
    price: tk(2950),
    weightGrams: 2100,
    stock: 10,
    sku: 'MM-HAMPER',
    images: [
      { shape: 'basket', palette: 'rust' },
      { shape: 'basket', palette: 'rust', view: 2 },
    ],
    seo: {
      title: 'Mati & Moni gift hamper',
      description:
        'A jute basket with a clay mug, six diyas and a kantha coaster, wrapped as a gift.',
    },
  },
  {
    slug: 'mug-and-coaster-gift-set',
    title: { en: 'Mug and coaster gift set', bn: 'মাটির মগ ও কোস্টার উপহার সেট' },
    description: {
      en: 'One clay mug and two clay coasters in a kraft box.',
      bn: 'একটি মাটির মগ আর দুটি মাটির কোস্টার, কাগজের বাক্সে।',
    },
    categories: ['gifts'],
    tags: ['gift', 'clay'],
    price: tk(1250),
    weightGrams: 900,
    stock: 22,
    sku: 'MM-MUGSET',
    images: [
      { shape: 'mug', palette: 'sage' },
      { shape: 'mug', palette: 'sage', view: 2 },
    ],
    seo: {
      title: 'Mug and coaster gift set',
      description: 'One clay mug and two clay coasters in a kraft box.',
    },
  },
  {
    slug: 'cushion-and-diya-gift-set',
    title: { en: 'Kantha cushion and diya gift set', bn: 'কাঁথা কুশন ও প্রদীপ উপহার সেট' },
    description: {
      en: 'A kantha cushion cover and three clay diyas, wrapped together.',
      bn: 'একটি কাঁথা কুশন কভার আর তিনটি মাটির প্রদীপ, একসঙ্গে মোড়ানো।',
    },
    categories: ['gifts'],
    tags: ['gift', 'kantha'],
    price: tk(1850),
    weightGrams: 800,
    stock: 12,
    sku: 'MM-CUSHSET',
    images: [
      { shape: 'cushion', palette: 'rose' },
      { shape: 'cushion', palette: 'rose', view: 2 },
    ],
    seo: {
      title: 'Kantha cushion and diya gift set',
      description: 'A kantha cushion cover and three clay diyas, wrapped as a gift.',
    },
  },
]
