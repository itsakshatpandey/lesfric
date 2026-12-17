export type Medium = 'in_person' | 'call' | 'video_call' | 'text' | 'other';

/** Who reached out first. */
export type Initiator = 'me' | 'them' | 'both';

export interface Person {
  id: string;
  userId: string;
  name: string;
  group: string | null;
  from: string | null;
  metAt: string | null;
  /** `YYYY-MM-DD` */
  dob: string | null;
  /** Free-form markdown about the person. */
  document: string;
  /** Things to bring up with them next time. */
  askNext: string[];
  createdAt: Date;
  updatedAt: Date;
}

/**
 * An interaction recorded on its own, outside the tracked time. It either has a start and
 * an end, or only the local `date` it happened on.
 */
export interface Interaction {
  id: string;
  userId: string;
  personIds: string[];
  date: string | null;
  start: Date | null;
  end: Date | null;
  summary: string | null;
  medium: Medium | null;
  initiatedBy: Initiator | null;
  topic: string | null;
  reason: string | null;
  /** The time entry it happened during. May point at an entry that has since been deleted. */
  timeEntryId: string | null;
  source: 'manual' | 'whatsapp' | 'instagram' | 'call_log';
  /** Reserved for imports: the record's id in the system it came from. */
  externalId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewPerson = Omit<Person, 'createdAt' | 'updatedAt'>;
export type NewInteraction = Omit<Interaction, 'createdAt' | 'updatedAt'>;

export const DEFAULT_TEMPLATE = `## About them


## Things they like


## Good to remember


## Talk to them about next time

- [ ] 
`;
