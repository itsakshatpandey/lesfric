// Ported from planning/reach-reference/place.mjs. The expressions are unchanged.
import type { Place } from './types.js';

export const INDIA =
  /\b(bengaluru|bangalore|hyderabad|pune|gurugram|gurgaon|noida|mumbai|chennai|new delhi|delhi|india|ind)\b/i;
const COUNTRY =
  /\b(us|usa|u\.s\.a?\.?|united states|america|americas|north america|canada|canadian|uk|united kingdom|england|ireland|europe|european|eu|emea|eea|germany|france|spain|portugal|italy|netherlands|poland|romania|sweden|norway|denmark|finland|switzerland|austria|belgium|greece|ukraine|serbia|estonia|lithuania|latvia|czech\w*|hungary|bulgaria|croatia|t(?:ü|u)rk(?:iye|ey)|israel|uae|dubai|egypt|nigeria|kenya|south africa|africa|mena|latam|latin america|south america|brazil|mexico|argentina|chile|colombia|peru|uruguay|australia|new zealand|anz|japan|korea|china|taiwan|hong kong|singapore|malaysia|indonesia|philippines|vietnam|thailand|pakistan|bangladesh|sri lanka|san francisco|new york|nyc|seattle|austin|boston|chicago|los angeles|denver|atlanta|toronto|vancouver|montreal|london|berlin|munich|paris|amsterdam|dublin|madrid|barcelona|lisbon|warsaw|stockholm|zurich|tel aviv|sydney|melbourne|tokyo|seoul|georgia|armenia|albania|kuala lumpur|manila|jakarta|bangkok|ho chi minh|hanoi|prague|budapest|bucharest|sofia|belgrade|tallinn|vilnius|riga|kyiv|istanbul|cairo|lagos|nairobi|cape town|bogot(?:á|a)|santiago|buenos aires|s(?:ã|a)o paulo|mexico city|guadalajara|helsinki|oslo|copenhagen|vienna|brussels|milan|porto|krak(?:ó|o)w|wroc(?:ł|l)aw|shanghai|beijing|shenzhen|hsinchu|taipei|auckland|california|texas|ca|ny|br|de|gb|pt|pl|est|pst|cst|edt|pdt)\b/i;
const WIDE = /\b(worldwide|anywhere|global(?:ly)?|international|apac|asia)\b/i;
const ONLY_THERE =
  /\b(must|need to|required to|have to)\b.{0,40}\b(based|located|reside|live|living)\b.{0,30}\b(us|u\.s\.|usa|united states|uk|united kingdom|canada|europe|eu|australia|germany)\b|authori[sz]ed to work in (the )?(us|u\.s\.|usa|united states|uk|united kingdom|canada|eu|australia)|\b(us|u\.s\.) (citizen|person)|security clearance|public sector|federal (agencies|government)/i;
const FROM =
  /work from anywhere|anywhere in the world|hire (globally|worldwide|from anywhere)|globally distributed|remote.{0,20}(worldwide|globally)/i;

// Two-letter codes in titles count only in capitals.
const titlePlace = (title: string) =>
  COUNTRY.test(title.replace(/\b(de|ca|est|br|pt|pl|gb|us)\b/g, ''));

/** "U.S. (Remote)" ends in a dot, which no word edge follows. */
const plainUs = (text: string) => text.replace(/\bU\.S\.(A\.)?/g, 'US');

export interface PlaceInput {
  title: string;
  location: string;
  /** The feed's own flag. */
  remote?: boolean;
  /** Countries the role is open to, when the board lists them. Empty is anywhere. */
  allowed?: string[] | undefined;
  visa?: string | undefined;
  description?: string;
  /** YC writes India as "IN". */
  yc?: boolean;
}

export function place({
  title: rawTitle,
  location: rawLocation,
  remote = false,
  allowed,
  visa,
  description = '',
  yc = false,
}: PlaceInput): Place {
  const title = plainUs(rawTitle);
  const location = plainUs(rawLocation);
  if (INDIA.test(title) || INDIA.test(location)) return 'india';
  if (yc && location.split(' / ').some((p) => /(^|, )IN$/.test(p.trim()))) return 'india';
  if (!remote && !/remote/i.test(location) && !WIDE.test(location)) return 'abroad';
  if (allowed) {
    return !allowed.length || allowed.some((a) => /^(in|india)$/i.test(a))
      ? 'remote_ok'
      : 'restricted';
  }
  if (titlePlace(title)) return 'restricted';
  if (WIDE.test(location) || /\b(global|worldwide|anywhere)\b/i.test(title)) return 'remote_ok';
  if (COUNTRY.test(location)) return 'restricted';
  // "MYS - Kuala Lumpur" and YC's "Remote (GE)" name a country by its code.
  if (/^(?!IND)[A-Z]{3} - /.test(location)) return 'restricted';
  if (yc && /Remote \((?![^)]*\bIN\b)[A-Z]{2}\b[^)]*\)/.test(location)) return 'restricted';
  if (visa && /citizen.*only|visa only|^only$/i.test(visa)) return 'restricted';
  if (ONLY_THERE.test(title + '\n' + description)) return 'restricted';
  if (FROM.test(description) || (visa && /not required/i.test(visa))) return 'remote_ok';
  return 'remote_unclear';
}
