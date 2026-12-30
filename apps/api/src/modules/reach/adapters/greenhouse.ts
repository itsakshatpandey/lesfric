import { htmlToText } from '../domain/text.js';
import type { Answer, Source } from '../domain/types.js';
import type { Detail, JobBoard, Listing, Posting } from '../ports.js';
import type { Http } from './http.js';
import { arr, date, expectList, obj, str } from './parse.js';

type Greenhouse = Extract<Source, { kind: 'greenhouse' }>;

const base = (s: Greenhouse) =>
  `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(s.board)}/jobs`;

const TYPES = /^(first_name|last_name|preferred_name|email|phone|resume|cover_letter)/;

export class GreenhouseBoard implements JobBoard {
  constructor(private readonly http: Http) {}

  async list(source: Source): Promise<Listing> {
    const s = source as Greenhouse;
    const data = obj(await this.http.json(base(s), { service: 'greenhouse' }));
    const postings = expectList(data['jobs'], "Greenhouse's feed").map((value): Posting => {
      const j = obj(value);
      const id = str(j['id']);
      return {
        externalId: id,
        title: str(j['title']),
        location: str(obj(j['location'])['name']),
        url: str(j['absolute_url']),
        // `absolute_url` often leads to the company's own site, without a form.
        applyUrl: `https://job-boards.greenhouse.io/embed/job_app?for=${encodeURIComponent(s.board)}&token=${encodeURIComponent(id)}`,
        description: null,
        postedAt: date(j['first_published']),
        salaryText: null,
        version: str(j['updated_at']) || null,
      };
    });
    return { postings, total: postings.length, complete: true };
  }

  async detail(source: Source, posting: Posting): Promise<Detail> {
    const url = `${base(source as Greenhouse)}/${encodeURIComponent(posting.externalId)}?questions=true`;
    const data = obj(await this.http.json(url, { service: 'greenhouse' }));
    return {
      description: htmlToText(str(data['content'])),
      postedAt: date(data['first_published']) ?? posting.postedAt,
      questions: questions(arr(data['questions'])),
    };
  }
}

/** The form's own questions. Compliance and demographic ones are never read. */
function questions(values: unknown[]): Answer[] {
  return values.flatMap((value): Answer[] => {
    const q = obj(value);
    const field = obj(arr(q['fields'])[0]);
    const name = str(field['name']);
    if (TYPES.test(name) || str(field['type']) === 'input_file') return [];
    return [
      {
        field: name || null,
        question: str(q['label']).slice(0, 500),
        answer: null,
        required: q['required'] === true,
        options: arr(field['values'])
          .map((v) => str(obj(v)['label']).slice(0, 300))
          .filter(Boolean)
          .slice(0, 300),
        from: null,
      },
    ];
  });
}
