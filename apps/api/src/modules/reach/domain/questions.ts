import type { Answer, Profile } from './types.js';

const usual = (question: string): Answer => ({
  field: null,
  question,
  answer: null,
  required: false,
  options: [],
  from: null,
});

/** For forms whose questions the feed doesn't give. */
export const usualQuestions = (company: string): Answer[] =>
  [
    'LinkedIn profile',
    'GitHub profile',
    'Notice period or earliest start date',
    'Expected salary',
    `Why do you want to work at ${company}?`,
  ].map(usual);

const SENSITIVE =
  /salary|compensation|\bctc\b|notice|visa|sponsor|authori[sz]|relocat|gender|\brace\b|ethnic|religio|caste|disab|veteran|\bage\b|date of birth|\bdob\b|criminal|convict|relative|how did you hear|agree|consent|certify|acknowledge/i;

export const sensitive = (question: string) => SENSITIVE.test(question);

const words = (text: string) => new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);

/** Equal, or sharing at least 80% of their words. */
export function sameQuestion(a: string, b: string): boolean {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return false;
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / Math.max(x.size, y.size) >= 0.8;
}

function fact(question: string, profile: Profile): string | null {
  const { contact, education } = profile;
  const link = (rx: RegExp) => contact.links.find((l) => rx.test(`${l.label} ${l.url}`))?.url;
  const school = education[0];
  const found = /linkedin/i.test(question)
    ? link(/linkedin/i)
    : /github/i.test(question)
      ? link(/github/i)
      : /website|portfolio/i.test(question)
        ? link(/website|portfolio/i)
        : /graduat(e|ion|ing).{0,20}(year|date)|year of graduation|expected graduation/i.test(
              question,
            )
          ? /20\d\d(?!.*20\d\d)/.exec(school?.dates ?? '')?.[0]
          : /college|university|school|institution/i.test(question)
            ? school?.school
            : /\bdegree\b/i.test(question)
              ? school?.degree
              : /\b(current )?(city|location)\b|where .*(located|based)/i.test(question)
                ? contact.city
                : null;
  return found || null;
}

/** An answer to a choice question has to be one of the choices. */
const allowed = (question: Answer, answer: string): string | null =>
  question.options.length
    ? (question.options.find((o) => o.toLowerCase() === answer.trim().toLowerCase()) ?? null)
    : answer;

/** Fills from saved answers and plain facts. Sensitive questions are only ever the user's. */
export function fill(questions: readonly Answer[], profile: Profile): Answer[] {
  return questions.map((q) => {
    const saved = profile.answers.find((a) => a.answer && sameQuestion(a.question, q.question));
    if (saved) {
      const answer = allowed(q, saved.answer);
      if (answer !== null) return { ...q, answer, from: 'saved' as const };
    }
    if (!sensitive(q.question)) {
      const known = fact(q.question, profile);
      const answer = known === null ? null : allowed(q, known);
      if (answer !== null) return { ...q, answer, from: 'profile' as const };
    }
    return { ...q, answer: null, from: null };
  });
}

/** Open text questions that the tailoring call may draft. */
export const draftable = (q: Answer) =>
  q.answer === null && !q.options.length && !sensitive(q.question);
