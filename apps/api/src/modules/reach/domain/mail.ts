import { normaliseCompany, escapeRegExp } from './text.js';
import type { Stage } from './types.js';

export interface Mail {
  from: string;
  subject: string;
  text: string;
}

/** Systems that send on a company's behalf, so the company is named in the text. */
const APPLICANT_SYSTEM = /greenhouse|lever\.co|ashbyhq|myworkday|hackerrank|codesignal/i;

const STAGES: [Stage, RegExp][] = [
  // A rejection often mentions the interview, so it is looked for first.
  ['rejected', /unfortunately|not (be )?moving forward|other candidates|not to proceed/i],
  ['offer', /offer letter|pleased to offer/i],
  ['test', /assessment|coding (test|challenge)|hackerrank|codesignal/i],
  ['interview', /interview|schedule a call|availability/i],
];

export const stageOf = (mail: Mail): Stage | null =>
  STAGES.find(([, rx]) => rx.test(`${mail.subject}\n${mail.text}`))?.[0] ?? null;

export function names(mail: Mail, company: string): boolean {
  const name = normaliseCompany(company);
  if (name.length < 2) return false;
  const rx = new RegExp(`(?<![a-z0-9])${escapeRegExp(name)}(?![a-z0-9])`, 'i');
  const where = APPLICANT_SYSTEM.test(mail.from)
    ? `${mail.from}\n${mail.subject}\n${mail.text}`
    : `${mail.from}\n${mail.subject}`;
  return rx.test(where.toLowerCase());
}

export interface Alert {
  id: string;
  title: string;
  company: string;
  location: string;
}

const JOB_LINK = /linkedin\.com\/(?:comm\/)?jobs\/view\/(\d{6,})/i;
const NOISE =
  /^(view job|easy apply|actively|apply|promoted|be an early|fast growing|\d+ (school |company )?(alumni|connections?)|this company|your job alert|new jobs|jobs similar|see all|-{3,})/i;

/** The jobs in a LinkedIn alert: title, company and place above each job's link. */
export function linkedInAlerts(text: string): Alert[] {
  const out = new Map<string, Alert>();
  let above: string[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const id = JOB_LINK.exec(line)?.[1];
    if (id) {
      const [title, company, location] = above.slice(-3);
      // Anything that doesn't fit this layout is passed over.
      if (title && company && location && !out.has(id)) {
        out.set(id, {
          id,
          title: title.slice(0, 200),
          company: company.slice(0, 120),
          location: location.slice(0, 200),
        });
      }
      above = [];
    } else if (/^-{3,}$|https?:\/\//.test(line)) {
      above = [];
    } else if (!NOISE.test(line)) {
      above.push(line);
    }
  }
  return [...out.values()];
}
