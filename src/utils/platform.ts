export type PlatformDeviceType = 'mobile' | 'tablet' | 'desktop';

export type PlatformOS =
  | 'android'
  | 'ios'
  | 'windows'
  | 'macos'
  | 'linux'
  | 'chromeos'
  | 'other';

export type PlatformBrowser =
  | 'chrome'
  | 'edge'
  | 'samsung'
  | 'opera'
  | 'firefox'
  | 'safari'
  | 'other';

export interface PlatformInfo {
  deviceType: PlatformDeviceType;
  os: PlatformOS;
  browser: PlatformBrowser;
}

interface NavigatorUADataBrand {
  brand: string;
  version: string;
}

interface NavigatorUADataLike {
  brands?: NavigatorUADataBrand[];
  mobile?: boolean;
  platform?: string;
}

export function detectPlatform(): PlatformInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      deviceType: 'desktop',
      os: 'other',
      browser: 'other',
    };
  }

  const nav = navigator as Navigator & { userAgentData?: NavigatorUADataLike };
  const ua = (nav.userAgent || '').toLowerCase();
  const uaData = nav.userAgentData;
  const uaDataPlatform = (uaData?.platform || '').toLowerCase();
  const maxTouchPoints = nav.maxTouchPoints || 0;

  // 1. Operating system detection (treat iPadOS Mac-like UA with touch as iOS tablet)
  const isIPadOS = ua.includes('macintosh') && maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || isIPadOS;

  let os: PlatformOS = 'other';
  if (isIOS) {
    os = 'ios';
  } else if (/android/.test(ua) || uaDataPlatform === 'android') {
    os = 'android';
  } else if (/cros/.test(ua) || uaDataPlatform === 'chrome os' || uaDataPlatform === 'chromeos') {
    os = 'chromeos';
  } else if (/win/.test(uaDataPlatform) || /windows/.test(ua)) {
    os = 'windows';
  } else if (/mac/.test(uaDataPlatform) || /macintosh|mac os x/.test(ua)) {
    os = 'macos';
  } else if (/linux/.test(uaDataPlatform) || /linux/.test(ua)) {
    os = 'linux';
  }

  // 2. Device type detection
  let deviceType: PlatformDeviceType = 'desktop';
  if (os === 'ios') {
    deviceType = /ipad/.test(ua) || isIPadOS ? 'tablet' : 'mobile';
  } else if (os === 'android') {
    if (uaData?.mobile === true || /\bmobile\b/.test(ua)) {
      deviceType = 'mobile';
    } else {
      deviceType = 'tablet';
    }
  } else if (/tablet|playbook|silk/.test(ua)) {
    deviceType = 'tablet';
  } else if (
    uaData?.mobile === true ||
    /mobi|phone|blackberry|iemobile|opera mini/.test(ua)
  ) {
    deviceType = 'mobile';
  }

  // 3. Browser detection (ordered from most specific Chromium forks to generic)
  const brandList = (uaData?.brands || []).map((b) => b.brand.toLowerCase());
  const hasBrand = (needle: string) => brandList.some((b) => b.includes(needle));

  let browser: PlatformBrowser = 'other';
  if (/edg\/|edga\/|edgios\//.test(ua) || hasBrand('microsoft edge')) {
    browser = 'edge';
  } else if (/samsungbrowser/.test(ua) || hasBrand('samsung internet')) {
    browser = 'samsung';
  } else if (/opr\/|opera/.test(ua) || hasBrand('opera')) {
    browser = 'opera';
  } else if (/firefox\/|fxios/.test(ua)) {
    browser = 'firefox';
  } else if (
    /chrome\/|crios\/|chromium/.test(ua) ||
    hasBrand('google chrome') ||
    hasBrand('chromium')
  ) {
    browser = 'chrome';
  } else if (/safari\//.test(ua) && !/android/.test(ua)) {
    browser = 'safari';
  }

  return {
    deviceType,
    os,
    browser,
  };
}
