export interface WebsiteContactSettings {
  phone1: string;
  phone2: string;
  whatsapp: string;
  email: string;
  address: string;
}

export interface WebsiteImageSettings {
  heroImage: string;
  aboutImage: string;
}

export interface WebsiteNoticeBanner {
  enabled: boolean;
  labelSw: string;
  labelEn: string;
  titleSw: string;
  titleEn: string;
  bodySw: string;
  bodyEn: string;
}

export type WebsiteLibrarySectionType = 'vitabu' | 'makala' | 'miongozo';
export type WebsiteLibraryLevel = 'primary' | 'secondary' | 'general';

export interface WebsiteLibraryItem {
  id: string;
  sectionType?: WebsiteLibrarySectionType;
  level?: WebsiteLibraryLevel;
  className?: string;
  titleSw: string;
  titleEn: string;
  categorySw: string;
  categoryEn: string;
  descSw: string;
  descEn: string;
  contentSw: string;
  contentEn: string;
  url: string;
  imageUrl?: string;
  fileId?: string;
  fileName?: string;
  fileSize?: number;
  fileUrl?: string;
  fileType?: string;
}

export function resolveLibrarySectionType(item: WebsiteLibraryItem): WebsiteLibrarySectionType {
  if (item.sectionType === 'vitabu' || item.sectionType === 'makala' || item.sectionType === 'miongozo') {
    return item.sectionType;
  }
  const cat = `${item.categorySw || ''} ${item.categoryEn || ''}`.toLowerCase();
  if (cat.includes('kitabu') || cat.includes('vitabu') || cat.includes('book')) {
    return 'vitabu';
  }
  if (cat.includes('mwongozo') || cat.includes('miongozo') || cat.includes('guide')) {
    return 'miongozo';
  }
  return 'makala';
}

export type WebsiteResultCategory =
  | 'primary'
  | 'secondary'
  | 'region'
  | 'district'
  | 'other';

export interface WebsiteResultLink {
  id: string;
  category: WebsiteResultCategory;
  titleSw: string;
  titleEn: string;
  subtitleSw: string;
  subtitleEn: string;
  year: string;
  url: string;
}

export interface WebsiteSettings {
  contact: WebsiteContactSettings;
  images: WebsiteImageSettings;
  noticeBanner: WebsiteNoticeBanner;
  library: WebsiteLibraryItem[];
  resultLinks: WebsiteResultLink[];
  updatedAt: string;
}

export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettings = {
  contact: {
    phone1: '0676625503',
    phone2: '0783432534',
    whatsapp: '0783432534',
    email: 'info@robemamfumo.site',
    address: '',
  },
  images: {
    heroImage: '',
    aboutImage: '',
  },
  noticeBanner: {
    enabled: false,
    labelSw: 'TAARIFA MAALUM',
    labelEn: 'SPECIAL NOTICE',
    titleSw: '',
    titleEn: '',
    bodySw: '',
    bodyEn: '',
  },
  library: [
    {
      id: 'marks-entry',
      sectionType: 'miongozo',
      titleSw: 'Kuingiza Alama & Uchambuzi',
      titleEn: 'Marks Entry & Analysis',
      categorySw: 'Mwongozo 01',
      categoryEn: 'Guide 01',
      descSw:
        'Hatua rahisi za kuingiza alama za wanafunzi, kukokotoa wastani, nafasi na daraja kiotomatiki.',
      descEn:
        'Simple steps to record student marks, calculate averages, ranks, and grades automatically.',
      contentSw:
        '1. Ingia kwenye mfumo kupitia kitufe cha Mifumo / Login kwa akaunti ya mwalimu au mkuu wa shule.\n2. Chagua darasa au kidato husika (Shule ya Msingi: Awali hadi Darasa la VII · Sekondari: Kidato cha I hadi VI) na aina ya mtihani.\n3. Weka alama kwa kila somo — mfumo unakokotoa jumla, wastani, daraja (A–E / A–F) na nafasi mara moja.\n4. Hifadhi mabadiliko; data zinalindwa kwenye seva ya Netfasta na nakala ya Firebase.',
      contentEn:
        '1. Sign in via Systems / Login using your teacher or head teacher account.\n2. Select the class or form (Primary: Pre-Primary–Standard VII · Secondary: Form I–VI) and exam type.\n3. Enter marks per subject — totals, averages, grades (A–E / A–F), and rankings update automatically.\n4. Save changes; records are protected on the Netfasta server and backed up to Firebase.',
      url: '',
    },
    {
      id: 'a5-reports',
      sectionType: 'miongozo',
      titleSw: 'Ripoti za A5 & Uchapishaji',
      titleEn: 'A5 Reports & Printing',
      categorySw: 'Mwongozo 02',
      categoryEn: 'Guide 02',
      descSw:
        'Jinsi ya kuchapisha ripoti ya mwanafunzi inayotoshea ukurasa mmoja wa A5 au PDF bila kukatika.',
      descEn:
        'How to print student report cards cleanly on a single A5 sheet or PDF with exact alignment.',
      contentSw:
        '1. Fungua sehemu ya Ripoti za Wanafunzi baada ya kukamilisha uingizaji wa alama.\n2. Chagua lugha ya ripoti (Kiswahili au English) — majina ya masomo na vichwa vyote vinabadilika.\n3. Kwenye dirisha la kuchapisha (Print), chagua ukubwa wa karatasi A5 na Scale: Fit to page.\n4. Pakua PDF ili kuituma au kuichapisha kwa urahisi kwenye Adobe Acrobat au printa ya shule.',
      contentEn:
        '1. Open Student Reports after completing marks entry for the class.\n2. Switch report language (Kiswahili or English) so all headers and subjects match your choice.\n3. In the print dialog, choose paper size A5 and Fit to page for a crisp single-page sheet.\n4. Export as PDF for easy sharing or printing in Adobe Acrobat or any school printer.',
      url: '',
    },
    {
      id: 'qr-verification',
      sectionType: 'miongozo',
      titleSw: 'Uhakiki wa Ripoti kwa QR',
      titleEn: 'QR Code Report Verification',
      categorySw: 'Mwongozo 03',
      categoryEn: 'Guide 03',
      descSw:
        'Mzazi au msimamizi anaweza kuscan QR code kuthibitisha uhalali wa ripoti ya mwanafunzi.',
      descEn:
        'Parents and officials can scan the QR code to verify any printed report card instantly.',
      contentSw:
        '1. Kila ripoti inayotolewa ina QR code ya kipekee katika sehemu ya mzazi/mlezi.\n2. Fungua kamera ya simu na uelekeze kwenye QR code iliyochapishwa kwenye ripoti.\n3. Kiungo kitafungua ripoti rasmi iliyohifadhiwa kwenye mfumo ikiwa na muundo sawa na wa kuchapisha.\n4. Unaweza pia kuhakiki kupitia Ukurasa wa Mzazi / Hakiki QR kutoka kwenye menyu ya juu.',
      contentEn:
        '1. Every generated report card includes a unique QR code in the parent/guardian section.\n2. Open your phone camera and scan the QR code printed on the report sheet.\n3. The link opens the official verified report matching the exact printed layout.\n4. You can also verify manually through Parent Portal / Verify QR in the top menu.',
      url: '',
    },
    {
      id: 'parent-portal',
      sectionType: 'miongozo',
      titleSw: 'Ukurasa wa Mzazi & Matangazo',
      titleEn: 'Parent Portal & Notices',
      categorySw: 'Mwongozo 04',
      categoryEn: 'Guide 04',
      descSw:
        'Njia rahisi kwa wazazi kufuatilia matokeo ya watoto wao, taarifa za shule na matangazo muhimu.',
      descEn:
        'Easy access for parents to check student results, school updates, and official announcements.',
      contentSw:
        '1. Bonyeza Mifumo / Login → Ukurasa wa Mzazi / Hakiki QR kwenye menyu ya juu.\n2. Chagua shule au ingiza msimbo wa uhakiki wa ripoti ulio kwenye fomu ya mwanafunzi.\n3. Soma matangazo rasmi yaliyotumwa na uongozi wa shule moja kwa moja kwenye ubao wa taarifa.\n4. Kwa msaada wowote wa akaunti au matokeo, wasiliana kupitia WhatsApp 0783432534.',
      contentEn:
        '1. Click Systems / Login → Parent Portal / Verify QR from the top navigation menu.\n2. Select the school or enter the report verification code printed on the student sheet.\n3. View official school notices published directly by school administration.\n4. For any account or results assistance, reach us on WhatsApp at 0783432534.',
      url: '',
    },
  ],
  resultLinks: [],
  updatedAt: '',
};
