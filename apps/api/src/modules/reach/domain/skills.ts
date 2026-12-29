// Ported from planning/reach-reference/skills.mjs.
import { SKILLS, type Skill } from './skills.data.js';
import { escapeRegExp } from './text.js';
import type { Ask } from './types.js';

const PLUS_HEAD =
  /^(?:[•\-*\d.\s]*)(?:.{0,30})\b(?:preferred|nice[- ]to[- ]have|good[- ]to[- ]have|bonus|brownie|desired|desirable|additional (?:skills|qualifications)|plus(?:es)?|extra credit|stand out|even better)\b/i;
const MUST_HEAD =
  /\b(?:require(?:d|ments?)|qualifications?|must[- ]haves?|minimum|basic|what (?:you|we)|who you are|you (?:have|bring|are)|your (?:experience|skills|background)|skills|experience|looking for)\b/i;
const OTHER_HEAD =
  /\b(?:about|responsibilit|what you.{0,6}(?:do|build|work)|the role|your role|day[- ]to[- ]day|benefits|perks|why|our (?:stack|team|values)|who we are|how we|tech stack|life at|equal|compensation|impact|overview|summary|description|location|key job|a day in)/i;
const PLUS_LINE =
  /\b(?:is|are|would be|as|considered) (?:an? )?(?:strong |big |huge |definite |added |distinct )?(?:plus|bonus|advantage|asset)\b|\bnice to have\b|\bgood to have\b|\bpreferred\b|\bpreferabl[ey]\b|\bbonus\b|\ba plus\b|\bideally\b|\bdesirable\b/i;
const ASKS =
  /\b(?:experienced?|proficien(?:t|cy)|knowledge|familiar(?:ity)?|understanding|skills?|expertise|fluen(?:t|cy)|hands[- ]on|strong|background)\b/i;
const YOU =
  /\b(?:you|your|candidates?|applicants?|we(?:'re| are) looking for)\b|^(?:strong|experience|proficien|knowledge|familiar|understanding|hands|solid|good|expert|working)/i;
const CHOICE =
  /\bor\b|\b(?:one|any|some) of\b|\bat least one\b|\bsuch as\b|\blike\b|\be\.g\b|\bsimilar\b|\bequivalent\b|\betc\b/i;

const RANK = { must: 2, plus: 1, named: 0 } as const;

/** A skill the user added, matched as whole words. */
export function customSkill(name: string): Skill {
  return {
    name,
    area: 'Other',
    after: null,
    family: null,
    rx: new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(name)}(?![A-Za-z0-9])`, 'i'),
  };
}

export const allSkills = (custom: readonly string[]): Skill[] => [
  ...SKILLS,
  ...custom.filter((n) => !SKILLS.some((s) => s.name === n)).map(customSkill),
];

/** The skills a description asks for, and how much it wants each. */
export function asks(text: string, custom: readonly string[] = []): Ask[] {
  const all = allSkills(custom);
  let part: 'plus' | 'must' | 'other' = 'other';
  const out = new Map<string, Ask>();
  for (const line of text.split('\n')) {
    const l = line.trim();
    if (!l) continue;
    const bullet = /^[•\-*·]/.test(l);
    const short = l.length <= 70 && !bullet && !/[.;,]$/.test(l);
    if (short || /^[^.]{3,50}:$/.test(l)) {
      if (PLUS_HEAD.test(l)) part = 'plus';
      else if (OTHER_HEAD.test(l)) part = 'other';
      else if (MUST_HEAD.test(l)) part = 'must';
    }
    for (const sent of l.split(/(?<=[.;!?])\s+(?=[A-Z•])/)) {
      const hits = all
        .map((k) => ({ k, at: sent.search(k.rx) }))
        .filter((h) => h.at >= 0)
        .sort((a, b) => a.at - b.at);
      if (!hits.length) continue;
      const section = part;
      const need: Ask['need'] =
        PLUS_LINE.test(sent) || section === 'plus'
          ? 'plus'
          : section === 'must' || (ASKS.test(sent) && (bullet || YOU.test(sent)))
            ? 'must'
            : 'named';
      // Whether several of one family in this sentence are a choice between them.
      const choice = (family: string) => {
        const same = hits.filter((h) => h.k.family === family);
        const first = same[0];
        const last = same.at(-1);
        if (!first || !last || same.length < 2) return false;
        return (
          CHOICE.test(sent.slice(Math.max(0, first.at - 60), last.at + 40)) ||
          /^[^,;]*\/[^,;]*$/.test(sent.slice(first.at, last.at))
        );
      };
      const groups = new Map<string, string[]>();
      for (const { k } of hits) {
        const group = k.family && choice(k.family) ? k.family : k.name;
        const names = groups.get(group);
        if (names) names.push(k.name);
        else groups.set(group, [k.name]);
      }
      for (const names of groups.values()) {
        const key = [...names].sort().join('|');
        const old = out.get(key);
        if (!old || RANK[need] > RANK[old.need]) {
          out.set(key, { any: names, need, quote: sent.slice(0, 200) });
        }
      }
    }
  }
  // A skill asked for on its own beats the same skill inside a choice; a weaker repeat is dropped.
  let list = [...out.values()];
  list = list.filter(
    (a) =>
      !list.some(
        (b) =>
          b !== a &&
          RANK[b.need] >= RANK[a.need] &&
          (b.any.length < a.any.length || RANK[b.need] > RANK[a.need]) &&
          b.any.every((x) => a.any.includes(x)),
      ),
  );
  return list
    .filter(
      (a) =>
        !list.some(
          (b) =>
            b !== a &&
            RANK[b.need] >= RANK[a.need] &&
            a.any.length < b.any.length &&
            a.any.every((x) => b.any.includes(x)) &&
            a.need === 'named',
        ),
    )
    .sort((a, b) => RANK[b.need] - RANK[a.need]);
}

/** The skills a piece of text shows, e.g. a resume. */
export const found = (text: string, custom: readonly string[] = []): string[] =>
  allSkills(custom)
    .filter((s) => s.rx.test(text))
    .map((s) => s.name);
