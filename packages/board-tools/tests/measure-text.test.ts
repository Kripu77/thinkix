import { expect, it } from 'vitest';
import { measureText } from '../src/server/measure-text';

const LABELS = [
  'Customer data',
  'Sign in -> dashboard',
  'A --> B <-- C',
  'fi ffi office flow',
  'Payment failed: retry in 5 minutes',
  'WAVE To Yo AV',
  '\ue2c2\u2002Customer data',
  '\ue1de\u2002Orders API',
  '99.95% uptime (SLA)',
  'naïve café résumé',
];

// Measured in Chromium with the fonts the app loads.
it.each([
  ['14px Geist', [94.5, 135.8, 93.1, 94.6, 215.7, 94.5, 115.5, 89.2, 132.9, 116.5]],
  ['bold 14px Geist', [101.3, 143.0, 93.5, 104.0, 230.7, 100.6, 122.3, 94.0, 141.5, 125.0]],
  ['14px Shantell Sans', [99.8, 144.9, 91.4, 105.6, 230.8, 104.8, 120.8, 96.8, 141.3, 121.9]],
  ['bold 14px Shantell Sans', [108.7, 155.8, 95.0, 113.5, 250.4, 109.6, 129.7, 102.7, 150.1, 132.2]],
  ['14px JetBrains Mono', [109.2, 168.0, 109.2, 151.2, 285.6, 109.2, 130.2, 105.0, 159.6, 142.8]],
])('is within a pixel of the browser in %s', (font, widths) => {
  LABELS.forEach((label, index) => expect(Math.abs(measureText(label, font) - widths[index])).toBeLessThan(1));
});

it.each(['hugepx Geist', 'NaNpx Geist', '1.2.3px Geist'])('still gives a width for %s', (font) => {
  expect(measureText('Label', font)).toBeGreaterThan(0);
});
