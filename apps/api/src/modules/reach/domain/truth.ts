import { SKILLS } from './skills.data.js';
import { escapeRegExp } from './text.js';
import type { Change, Item, Profile, Refused, ResumeContent } from './types.js';

/** Tools that a rewording must not introduce, beside the skills list. */
const TECH =
  'ansible airflow android angular apache argocd bash bigquery bitbucket bootstrap cassandra celery circleci clickhouse cloudflare cloudfront cloudwatch consul cypress databricks dbt django dynamodb ec2 ecs eks elasticsearch electron envoy etcd express fastapi figma firebase flask flink flutter gatsby gcp github gitlab grafana graphql grpc hadoop haskell helm heroku hibernate hive istio jenkins jest jira junit kibana kotlin kubeflow lambda langchain laravel llamaindex logstash lucene mariadb matplotlib memcached mlflow mongoose mqtt mysql nats neo4j nestjs netlify nginx nomad numpy oauth onnx openapi opencv opentelemetry oracle pandas perl php pinecone playwright podman postman presto prisma prometheus protobuf pulsar pulumi pytest pytorch rabbitmq rails redshift redux remix rest ruby rxjs s3 sagemaker salesforce sass scala selenium sentry sklearn snowflake solidity spark splunk spring sqlite sqs storybook supabase svelte swift tailwind tensorflow terraform thrift tomcat trino unity vault vercel vite vitest vue wasm webpack websocket xgboost zookeeper'.split(
    ' ',
  );

const CLAIMS = [
  'led',
  'owned',
  'architected',
  'spearheaded',
  'managed',
  'founded',
  'headed',
  'directed',
  'launched',
  'pioneered',
  'drove',
  'mentored',
];

const STOP = new Set(
  'with that this from into over under than then them they their which while when where were have been also using used uses based through across between within about each other more most such only both after before'.split(
    ' ',
  ),
);

const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];

export function numbers(text: string): string[] {
  const plain = text
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/\+/g, ' ')
    .replace(new RegExp(`\\b(${NUMBER_WORDS.join('|')})\\b`, 'g'), (w) =>
      String(NUMBER_WORDS.indexOf(w)),
    );
  return plain.match(/\d+(?:\.\d+)?/g) ?? [];
}

const norm = (text: string) => text.toLowerCase().replace(/[-‐‑]/g, '');

const holds = (haystack: string, token: string) =>
  new RegExp(`(?<![a-z0-9])${escapeRegExp(token)}(?![a-z0-9])`).test(haystack);

/** Names, acronyms and anything that looks like a technology. */
export function terms(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/[A-Za-z0-9+#][A-Za-z0-9+#./‐‑-]*/g)) {
    const token = m[0].replace(/[./-]+$/, '');
    const before = text.slice(0, m.index).trimEnd();
    const midSentence = before !== '' && !/[.!?]$/.test(before);
    if (
      /^.+[A-Z]/.test(token) ||
      /[\d+#.]/.test(token) ||
      (token.length > 1 && token === token.toUpperCase() && /[A-Z]/.test(token)) ||
      (midSentence && /^[A-Z]/.test(token))
    ) {
      out.push(token);
    }
  }
  return out;
}

const stems = (text: string) =>
  norm(text)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 3 && !STOP.has(w))
    .map((w) => w.slice(0, 5));

function invented(text: string, context: string): string | null {
  const where = norm(context);
  const term = terms(text).find((t) => !holds(where, norm(t)));
  if (term) return `"${term}" isn't in the original`;
  const skill = SKILLS.find((k) => k.rx.test(text) && !k.rx.test(context));
  if (skill) return `${skill.name} isn't in the original`;
  const low = norm(text);
  const tool = TECH.find((t) => holds(low, t) && !holds(where, t));
  return tool ? `"${tool}" isn't in the original` : null;
}

/** Why a rewording can't be used, or null when it says no more than the source. */
export function untrue(
  text: string,
  source: string,
  context: string,
  options: { drift: boolean } = { drift: true },
): string | null {
  const had = new Set(numbers(source));
  const added = numbers(text).find((n) => !had.has(n));
  if (added !== undefined) return `The number ${added} isn't in the original`;
  const unknown = invented(text, context);
  if (unknown) return unknown;
  const claim = CLAIMS.find((c) => holds(text.toLowerCase(), c) && !holds(source.toLowerCase(), c));
  if (claim) return `"${claim}" claims more than the original`;
  if (options.drift) {
    const known = new Set(stems(source));
    const words = stems(text);
    const missing = words.filter((w) => !known.has(w)).length;
    if (words.length && missing / words.length > 0.35) return 'Too different from the original';
  }
  return null;
}

const contextOf = (item: Item) =>
  [
    item.title,
    item.organisation,
    item.subtitle,
    item.stack,
    ...item.bullets.map((b) => b.text),
  ].join('\n');

export interface Tailored {
  items: { id: string; bullets: { id: string; text: string }[] }[];
  skills: { id: string; items: string[] }[];
  extraSkills: string[];
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const GROUP_FOR: Record<string, RegExp> = {
  Languages: /language/i,
  Backend: /backend|framework/i,
  Frontend: /frontend|framework|web/i,
  Data: /database|data/i,
  'Cloud and infrastructure': /tool|cloud|infra|devops/i,
  AI: /ai\b|ml\b|machine/i,
};

/**
 * Builds the resume from what Claude chose. Everything but bullet wording and order is copied
 * from the profile, and a wording that says more than its source is put back.
 */
export function assemble(
  profile: Profile,
  reply: Tailored,
  known: readonly string[],
): { content: ResumeContent; changes: Change[]; refused: Refused[] } {
  const changes: Change[] = [];
  const refused: Refused[] = [];
  const byId = new Map(profile.items.map((i) => [i.id, i]));

  const rebuild = (item: Item, chosen: { id: string; text: string }[]): Item => {
    const sources = new Map(item.bullets.map((b) => [b.id, b]));
    const used = new Set<string>();
    const bullets = chosen.flatMap((c) => {
      const source = sources.get(c.id);
      // An id from nowhere, or from another item, is dropped.
      if (!source || used.has(c.id)) return [];
      used.add(c.id);
      const text = c.text.trim();
      if (!text || text === source.text) return [source];
      const why = untrue(text, source.text, contextOf(item));
      if (why) {
        refused.push({ bulletId: c.id, tried: text.slice(0, 600), why });
        return [source];
      }
      changes.push({ kind: 'reworded', bulletId: c.id, before: source.text, after: text });
      return [{ id: c.id, text: text.slice(0, 600) }];
    });
    // Every job held keeps at least one line.
    if (!bullets.length && item.kind === 'experience' && item.bullets[0]) {
      bullets.push(item.bullets[0]);
    }
    const kept = new Set(bullets.map((b) => b.id));
    for (const b of item.bullets) {
      if (!kept.has(b.id))
        changes.push({ kind: 'dropped', bulletId: b.id, before: b.text, after: null });
    }
    return { ...item, bullets };
  };

  const items: Item[] = [];
  const taken = new Set<string>();
  for (const chosen of reply.items) {
    const item = byId.get(chosen.id);
    if (!item || taken.has(item.id)) continue;
    taken.add(item.id);
    items.push(rebuild(item, chosen.bullets));
  }
  for (const item of profile.items) {
    if (taken.has(item.id)) continue;
    if (item.kind === 'experience') items.push(item);
    else changes.push({ kind: 'dropped', bulletId: null, before: item.title, after: null });
  }

  const skills = profile.skills.map((group) => {
    const chosen = reply.skills.find((g) => g.id === group.id);
    if (!chosen) return { ...group, items: [...group.items] };
    const picked = chosen.items.flatMap((name) => group.items.find((i) => same(i, name)) ?? []);
    return { ...group, items: picked.length ? [...new Set(picked)] : [...group.items] };
  });
  for (const name of reply.extraSkills) {
    const spelt = known.find((k) => same(k, name));
    if (!spelt || skills.some((g) => g.items.some((i) => same(i, spelt)))) continue;
    const area = SKILLS.find((k) => k.name === spelt)?.area ?? '';
    const fits = GROUP_FOR[area];
    const group = (fits && skills.find((g) => fits.test(g.group))) || skills.at(-1);
    if (!group) continue;
    group.items.push(spelt);
    changes.push({ kind: 'skill', bulletId: null, before: null, after: spelt });
  }

  return {
    content: { contact: profile.contact, education: profile.education, items, skills },
    changes,
    refused,
  };
}

/** A drafted answer may only use what the profile holds. */
export function untrueAnswer(answer: string, profile: Profile): string | null {
  const all = [
    ...profile.items.map(contextOf),
    ...profile.education.flatMap((e) => [e.school, e.degree, e.dates, e.detail]),
    ...profile.skills.flatMap((g) => g.items),
    profile.contact.city,
  ].join('\n');
  const had = new Set(numbers(all));
  const added = numbers(answer).find((n) => !had.has(n));
  if (added !== undefined) return `The number ${added} isn't in your profile`;
  const where = norm(all);
  const skill = SKILLS.find((k) => k.rx.test(answer) && !k.rx.test(all));
  if (skill) return `${skill.name} isn't in your profile`;
  const tool = TECH.find((t) => holds(norm(answer), t) && !holds(where, t));
  return tool ? `"${tool}" isn't in your profile` : null;
}
