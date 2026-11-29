'use strict'
// CSS layout viewports, not hardware-pixel emulation. Android display scaling,
// browser chrome and system insets can change the usable area on real devices.
const phones = [
  { name: 'iphone-se-2022', label: 'Apple iPhone SE (2022)', year: 2022, width: 375, height: 667, source: 'https://support.apple.com/en-us/111866' },
  { name: 'iphone-13-mini', label: 'Apple iPhone 13 mini', year: 2021, width: 375, height: 812, source: 'https://support.apple.com/en-gb/111873' },
  { name: 'pixel-6a', label: 'Google Pixel 6a', year: 2022, width: 412, height: 915, source: 'https://support.google.com/pixelphone/answer/7158570' },
  { name: 'galaxy-s22', label: 'Samsung Galaxy S22', year: 2022, width: 360, height: 780, source: 'https://images.samsung.com/is/content/samsung/assets/sg/business/insights/galaxy-s22-series-break-the-limits-of-your-enterprise/Galaxy-S22-Series-Break-the-limits-of-your-enterprise-1.pdf' },
  { name: 'xperia-ace-ii', label: 'Sony Xperia Ace II', year: 2021, width: 360, height: 748, source: 'https://www.sony.co.jp/news-release/202105/21-012/' },
  { name: 'xiaomi-12x', label: 'Xiaomi 12X', year: 2021, width: 393, height: 873, source: 'https://www.mi.com/global/product/xiaomi-12x/specs/' },
  { name: 'zenfone-9', label: 'ASUS Zenfone 9', year: 2022, width: 360, height: 800, source: 'https://www.asus.com/mobile-handhelds/phones/zenfone/zenfone-9/techspec/' },
].map(p => ({ ...p, zoom: 1, category: 'phone' }))
const profiles = [
  { name: 'desktop', label: 'Desktop', width: 1280, height: 900, zoom: 1 },
  { name: 'wide', label: 'Wide desktop', width: 2560, height: 1440, zoom: 1 },
  ...phones,
  { name: 'tablet', label: 'Tablet', width: 900, height: 1000, zoom: 1 },
  { name: 'small', label: '320px stress test', width: 320, height: 568, zoom: 1 },
  { name: 'landscape', label: 'iPhone SE landscape', width: 667, height: 375, zoom: 1 },
  { name: 'pixel-landscape', label: 'Pixel landscape', width: 915, height: 412, zoom: 1 },
  { name: 'zoom200', label: '200% zoom', width: 1280, height: 900, zoom: 2 },
  { name: 'zoom400', label: '400% zoom', width: 1280, height: 960, zoom: 4 },
]
function selectProfiles(fallback) {
  if (!process.env.UI_REVIEW_PROFILES) return fallback
  return process.env.UI_REVIEW_PROFILES.split(',').map(name => {
    const profile = profiles.find(p => p.name === name)
    if (!profile) throw new Error('Unknown UI review profile: ' + name)
    return profile
  })
}
module.exports = { phones, profiles, selectProfiles }
