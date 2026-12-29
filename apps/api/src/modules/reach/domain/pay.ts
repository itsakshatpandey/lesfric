import type { Salary, Settings } from './types.js';

const LAKH = 100_000;
const NUM = String.raw`(\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d+)?)`;
const SUFFIX = String.raw`\s*([kKmM])?`;
const TO = String.raw`\s*(?:-|–|—|to)\s*`;

const num = (value: string, suffix?: string) =>
  Number(value.replace(/,/g, '')) *
  (suffix?.toLowerCase() === 'k' ? 1000 : suffix?.toLowerCase() === 'm' ? 1_000_000 : 1);

const trim = (n: number) => String(Math.round(n * 10) / 10);

function build(
  currency: Salary['currency'],
  min: number,
  max: number,
  text: string,
  rates: Settings['rates'],
): Salary {
  const rate = currency === 'INR' ? 1 : rates[currency];
  const lakhMin = (min * rate) / LAKH;
  const lakhMax = (max * rate) / LAKH;
  const lakh =
    trim(lakhMin) === trim(lakhMax) ? trim(lakhMax) : `${trim(lakhMin)}–${trim(lakhMax)}`;
  const original = text.trim().replace(/\s+/g, ' ');
  return {
    min,
    max,
    currency,
    lakhMin,
    lakhMax,
    shown: currency === 'INR' ? `${original} (₹${lakh} L)` : `${original}, about ₹${lakh} L`,
  };
}

const LPA = new RegExp(
  String.raw`(?:(?:₹|\bINR|\bRs\.?)\s*)?${NUM}(?:${TO}(?:(?:₹|INR|Rs\.?)\s*)?${NUM})?\s*(?:LPA\b|lakhs?\b|lacs?\b|L\s*(?:p\.?a\.?\b|per annum))`,
  'i',
);
const RUPEES = new RegExp(
  String.raw`(?:₹|\bINR|\bRs\.?)\s*${NUM}${SUFFIX}(?:${TO}(?:(?:₹|INR|Rs\.?)\s*)?${NUM}${SUFFIX})?(?:\s*INR)?`,
  'i',
);
const FOREIGN = new RegExp(
  String.raw`(\$|€|£|\bUSD\s?|\bEUR\s?|\bGBP\s?)\s*${NUM}${SUFFIX}(?:${TO}(?:\$|€|£|USD\s?|EUR\s?|GBP\s?)?\s*${NUM}${SUFFIX})?`,
  'gi',
);

/** Pay that is written out. Figures that could be anything else are left alone. */
export function salary(text: string, settings: Pick<Settings, 'rates'>): Salary | null {
  const lpa = LPA.exec(text);
  if (lpa?.[1]) {
    const min = num(lpa[1]) * LAKH;
    const max = lpa[2] ? num(lpa[2]) * LAKH : min;
    if (max >= LAKH && max <= 1000 * LAKH) return build('INR', min, max, lpa[0], settings.rates);
  }
  const rupees = RUPEES.exec(text);
  if (rupees?.[1]) {
    let min = num(rupees[1], rupees[2]);
    let max = rupees[3] ? num(rupees[3], rupees[4]) : min;
    const after = text.slice(rupees.index + rupees[0].length, rupees.index + rupees[0].length + 15);
    if (/^\s*(\/|per )?\s*month/i.test(after)) {
      min *= 12;
      max *= 12;
    } else if (max > 0 && max < 100) {
      // Startups write "₹25 - ₹35" and mean lakh.
      min *= LAKH;
      max *= LAKH;
    }
    if (max >= LAKH) return build('INR', min, max, rupees[0], settings.rates);
  }
  for (const m of text.matchAll(FOREIGN)) {
    const [whole, sign = '', a = '', as, b, bs] = m;
    let min = num(a, as);
    let max = b ? num(b, bs) : min;
    // "$120 - $160K" means both are thousands.
    if (!as && bs && min < 1000) min *= bs.toLowerCase() === 'k' ? 1000 : 1_000_000;
    const after = text.slice(m.index + whole.length, m.index + whole.length + 20);
    const per = /^\s*(\/\s?|per |an? )?(hour|hr|hourly|month|monthly)\b/i.exec(after)?.[0] ?? '';
    const period = /^\s*(\/|per |an? )?\s*(hour|hr\b|hourly)/i.test(after)
      ? 2080
      : /^\s*(\/|per |an? )?\s*(month|monthly)/i.test(after)
        ? 12
        : 1;
    min *= period;
    max *= period;
    // Smaller or larger numbers are prices, funding and revenue.
    if (
      min < 5000 ||
      max > 2_000_000 ||
      /^\s*(\+|billion|bn|million|in (funding|revenue|arr))/i.test(after)
    ) {
      continue;
    }
    const currency = /€|EUR/i.test(sign) ? 'EUR' : /£|GBP/i.test(sign) ? 'GBP' : 'USD';
    return build(currency, min, max, whole + per, settings.rates);
  }
  return null;
}
