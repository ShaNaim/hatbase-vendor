/**
 * The 64 districts of Bangladesh, grouped by division, with the English names the
 * Haatbase API accepts (checked against real calls: see districts.test.ts and
 * API_FEEDBACK 31, there is no endpoint that lists them) and Bengali labels.
 */
export type District = { name: string; bn: string }
export type Division = { id: string; name: string; bn: string; districts: District[] }

const d = (name: string, bn: string): District => ({ name, bn })

export const DIVISIONS: Division[] = [
  {
    id: 'barishal',
    name: 'Barishal',
    bn: 'বরিশাল',
    districts: [
      d('Barguna', 'বরগুনা'),
      d('Barishal', 'বরিশাল'),
      d('Bhola', 'ভোলা'),
      d('Jhalokati', 'ঝালকাঠি'),
      d('Patuakhali', 'পটুয়াখালী'),
      d('Pirojpur', 'পিরোজপুর'),
    ],
  },
  {
    id: 'chattogram',
    name: 'Chattogram',
    bn: 'চট্টগ্রাম',
    districts: [
      d('Bandarban', 'বান্দরবান'),
      d('Brahmanbaria', 'ব্রাহ্মণবাড়িয়া'),
      d('Chandpur', 'চাঁদপুর'),
      d('Chattogram', 'চট্টগ্রাম'),
      d('Cumilla', 'কুমিল্লা'),
      d("Cox's Bazar", 'কক্সবাজার'),
      d('Feni', 'ফেনী'),
      d('Khagrachhari', 'খাগড়াছড়ি'),
      d('Lakshmipur', 'লক্ষ্মীপুর'),
      d('Noakhali', 'নোয়াখালী'),
      d('Rangamati', 'রাঙ্গামাটি'),
    ],
  },
  {
    id: 'dhaka',
    name: 'Dhaka',
    bn: 'ঢাকা',
    districts: [
      d('Dhaka', 'ঢাকা'),
      d('Faridpur', 'ফরিদপুর'),
      d('Gazipur', 'গাজীপুর'),
      d('Gopalganj', 'গোপালগঞ্জ'),
      d('Kishoreganj', 'কিশোরগঞ্জ'),
      d('Madaripur', 'মাদারীপুর'),
      d('Manikganj', 'মানিকগঞ্জ'),
      d('Munshiganj', 'মুন্সিগঞ্জ'),
      d('Narayanganj', 'নারায়ণগঞ্জ'),
      d('Narsingdi', 'নরসিংদী'),
      d('Rajbari', 'রাজবাড়ী'),
      d('Shariatpur', 'শরীয়তপুর'),
      d('Tangail', 'টাঙ্গাইল'),
    ],
  },
  {
    id: 'khulna',
    name: 'Khulna',
    bn: 'খুলনা',
    districts: [
      d('Bagerhat', 'বাগেরহাট'),
      d('Chuadanga', 'চুয়াডাঙ্গা'),
      d('Jashore', 'যশোর'),
      d('Jhenaidah', 'ঝিনাইদহ'),
      d('Khulna', 'খুলনা'),
      d('Kushtia', 'কুষ্টিয়া'),
      d('Magura', 'মাগুরা'),
      d('Meherpur', 'মেহেরপুর'),
      d('Narail', 'নড়াইল'),
      d('Satkhira', 'সাতক্ষীরা'),
    ],
  },
  {
    id: 'mymensingh',
    name: 'Mymensingh',
    bn: 'ময়মনসিংহ',
    districts: [
      d('Jamalpur', 'জামালপুর'),
      d('Mymensingh', 'ময়মনসিংহ'),
      d('Netrokona', 'নেত্রকোনা'),
      d('Sherpur', 'শেরপুর'),
    ],
  },
  {
    id: 'rajshahi',
    name: 'Rajshahi',
    bn: 'রাজশাহী',
    districts: [
      d('Bogura', 'বগুড়া'),
      d('Joypurhat', 'জয়পুরহাট'),
      d('Naogaon', 'নওগাঁ'),
      d('Natore', 'নাটোর'),
      d('Chapainawabganj', 'চাঁপাইনবাবগঞ্জ'),
      d('Pabna', 'পাবনা'),
      d('Rajshahi', 'রাজশাহী'),
      d('Sirajganj', 'সিরাজগঞ্জ'),
    ],
  },
  {
    id: 'rangpur',
    name: 'Rangpur',
    bn: 'রংপুর',
    districts: [
      d('Dinajpur', 'দিনাজপুর'),
      d('Gaibandha', 'গাইবান্ধা'),
      d('Kurigram', 'কুড়িগ্রাম'),
      d('Lalmonirhat', 'লালমনিরহাট'),
      d('Nilphamari', 'নীলফামারী'),
      d('Panchagarh', 'পঞ্চগড়'),
      d('Rangpur', 'রংপুর'),
      d('Thakurgaon', 'ঠাকুরগাঁও'),
    ],
  },
  {
    id: 'sylhet',
    name: 'Sylhet',
    bn: 'সিলেট',
    districts: [
      d('Habiganj', 'হবিগঞ্জ'),
      d('Moulvibazar', 'মৌলভীবাজার'),
      d('Sunamganj', 'সুনামগঞ্জ'),
      d('Sylhet', 'সিলেট'),
    ],
  },
]

export const DISTRICTS: District[] = DIVISIONS.flatMap((v) => v.districts)

/** Is this exactly one of the names we send? */
export function isDistrict(value: string): boolean {
  return DISTRICTS.some((x) => x.name === value)
}

/** The label for a district name the API gave back (the canonical English one), in `locale`. */
export function districtLabel(name: string, locale: 'en' | 'bn'): string {
  for (const division of DIVISIONS) {
    const hit = division.districts.find((x) => x.name === name)
    if (hit) return locale === 'bn' ? hit.bn : hit.name
  }
  return name
}
