import {
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { addDays, shortDate, todayIn, zonedParts } from '../../../../shared/lib/dates';
import { ApiError } from '../../../../shared/http/client';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { Feeling, Interaction, Person, Thought } from '../api/connect-api';
import { Avatar } from '../components/Avatar';
import { Calendar } from '../components/Calendar';
import { DocumentEditor } from '../components/DocumentEditor';
import { FeelingDialog } from '../components/FeelingDialog';
import { InteractionList } from '../components/InteractionList';
import { OpenInteraction, openingFor, type Opened } from '../components/OpenInteraction';
import { PersonDialog } from '../components/PersonDialog';
import { Segmented } from '../components/Segmented';
import { ThoughtDialog } from '../components/ThoughtDialog';
import { toneLabel } from '../domain/feelings';
import { birthday, daysAgo, duration, weekStart } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import {
  useDeletePerson,
  useFeelings,
  useFeelingTypes,
  useInteractionsWith,
  useNow,
  usePeople,
  usePerson,
  useTemplate,
  useThoughts,
  useUpdatePerson,
} from '../hooks/queries';
import s from './connect-pages.module.css';

export function PersonPage() {
  const { id = '' } = useParams();
  const person = usePerson(id);
  if (person.error instanceof ApiError && person.error.status === 404) {
    return <Navigate to="/connect/people" replace />;
  }
  if (!person.data) return <ErrorNote error={person.error} />;
  return <Profile key={person.data.id} person={person.data} />;
}

type Impression =
  | { kind: 'thought'; at: string; thought: Thought }
  | { kind: 'feeling'; at: string; feeling: Feeling };

type Editing =
  | { kind: 'person' }
  | { kind: 'delete' }
  | { kind: 'thought'; thought?: Thought }
  | { kind: 'feeling'; feeling?: Feeling };

const views = ['list', 'calendar'] as const;

function Profile({ person }: { person: Person }) {
  const { timezone } = useConnectDeps();
  const navigate = useNavigate();
  const now = useNow(30_000);
  const today = todayIn(timezone);
  const people = usePeople();
  const interactions = useInteractionsWith(person.id);
  const feelings = useFeelings(person.id);
  const thoughts = useThoughts(person.id);
  const types = useFeelingTypes();
  const template = useTemplate();
  const update = useUpdatePerson();
  const remove = useDeletePerson();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [view, setView] = useState<(typeof views)[number]>('list');
  const [date, setDate] = useState(today);

  const namesOf = (ids: string[]) =>
    ids.flatMap((pid) => people.data?.find((p) => p.id === pid)?.name ?? []);
  const items = interactions.data ?? [];
  const open = (item: Interaction) => {
    setOpened(openingFor(item, timezone));
  };
  const close = () => {
    setEditing(null);
  };

  const impressions: Impression[] = [
    ...(thoughts.data ?? []).map((t) => ({ kind: 'thought' as const, at: t.at, thought: t })),
    ...(feelings.data ?? []).map((f) => ({ kind: 'feeling' as const, at: f.at, feeling: f })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const when = (iso: string) => {
    const day = zonedParts(new Date(iso), timezone).date;
    return day === today ? 'Today' : shortDate(day, today);
  };
  const typeOf = (typeId: string) => types.data?.find((t) => t.id === typeId);
  const tones = (feelings.data ?? []).flatMap((f) => typeOf(f.feelingTypeId)?.tone ?? []);
  const mood = tones.length > 0 ? tones.reduce((a, b) => a + b, 0) / tones.length : null;

  const monday = weekStart(date);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const facts = [
    person.group,
    person.from && `from ${person.from}`,
    person.metAt && `met: ${person.metAt}`,
    person.dob && `birthday ${birthday(person.dob)}`,
  ].filter(Boolean);

  return (
    <>
      <Link to="/connect/people" className={s.back}>
        <ChevronLeft size={16} />
        People
      </Link>
      <div className={`${s.profile ?? ''} rise`}>
        <Avatar name={person.name} size={72} />
        <div>
          <h1>{person.name}</h1>
          {facts.length > 0 && (
            <div className={s.facts}>
              {facts.map((fact) => (
                <span key={fact}>{fact}</span>
              ))}
            </div>
          )}
        </div>
        <div className={s.buttons}>
          <Button
            onClick={() => {
              setEditing({ kind: 'person' });
            }}
          >
            <Pencil size={15} />
            Edit
          </Button>
          <Button
            icon
            variant="ghost"
            aria-label={`Delete ${person.name}`}
            title="Delete"
            onClick={() => {
              setEditing({ kind: 'delete' });
            }}
          >
            <Trash2 size={17} />
          </Button>
        </div>
      </div>
      <ErrorNote error={interactions.error ?? feelings.error ?? thoughts.error} />

      <div className={`${s.tiles ?? ''} rise`}>
        <div className={s.tile} data-hero data-testid="tile-time">
          <span>Time together</span>
          <b className="mono">{duration(person.totalMinutes * 60_000)}</b>
        </div>
        <div className={s.tile}>
          <span>Interactions</span>
          <b className="mono">{person.interactionCount}</b>
        </div>
        <div className={s.tile}>
          <span>Last seen</span>
          <b>{person.lastSeen ? daysAgo(person.lastSeen, today) : 'Not yet'}</b>
        </div>
        <div className={s.tile}>
          <span>Usually feels</span>
          <b>{mood === null ? 'No feelings yet' : toneLabel(mood)}</b>
        </div>
      </div>

      <div className={s.split}>
        <div className={s.stack}>
          <DocumentEditor
            title="Notes"
            value={person.document}
            empty="Nothing written about them yet."
            saving={update.isPending}
            error={update.error}
            onSave={(document, done) => {
              update.mutate({ id: person.id, patch: { document } }, { onSuccess: done });
            }}
            tools={(replace, draft) =>
              !draft.trim() &&
              template.data && (
                <Button
                  onClick={() => {
                    replace(template.data);
                  }}
                >
                  Start from template
                </Button>
              )
            }
          />
        </div>
        <section className={`${s.panel ?? ''} rise`}>
          <header>
            <h3>Impressions</h3>
            <div className={s.buttons}>
              <Button
                onClick={() => {
                  setEditing({ kind: 'thought' });
                }}
              >
                <MessageSquare size={15} />
                Thought
              </Button>
              <Button
                onClick={() => {
                  setEditing({ kind: 'feeling' });
                }}
              >
                <Heart size={15} />
                Feeling
              </Button>
            </div>
          </header>
          {impressions.length === 0 ? (
            <p className={s.muted}>Thoughts and feelings about {person.name} will show up here.</p>
          ) : (
            <ul className={s.impressions}>
              {impressions.map((item) => {
                const type = item.kind === 'feeling' ? typeOf(item.feeling.feelingTypeId) : null;
                const text = item.kind === 'thought' ? item.thought.text : item.feeling.note;
                return (
                  <li key={item.kind === 'thought' ? item.thought.id : item.feeling.id}>
                    <button
                      type="button"
                      className={s.impression}
                      data-testid="impression"
                      onClick={() => {
                        setEditing(
                          item.kind === 'thought'
                            ? { kind: 'thought', thought: item.thought }
                            : { kind: 'feeling', feeling: item.feeling },
                        );
                      }}
                    >
                      <small>
                        {type && <i style={{ '--color': type.color } as CSSProperties} />}
                        <b>{type ? type.name : 'Thought'}</b>
                        {when(item.at)}
                      </small>
                      {text && <p>{text}</p>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className={s.toolbar}>
        <Segmented label="History view" options={views} value={view} onChange={setView} />
        {view === 'calendar' && (
          <div className={s.dates}>
            <Button
              icon
              aria-label="Previous week"
              onClick={() => {
                setDate(addDays(date, -7));
              }}
            >
              <ChevronLeft size={18} />
            </Button>
            <div className={s.week}>
              {shortDate(monday, today)} – {shortDate(addDays(monday, 6), today)}
            </div>
            <Button
              icon
              aria-label="Next week"
              disabled={monday >= weekStart(today)}
              onClick={() => {
                const next = addDays(date, 7);
                setDate(next > today ? today : next);
              }}
            >
              <ChevronRight size={18} />
            </Button>
          </div>
        )}
        <div className={s.end}>
          <Button
            variant="primary"
            onClick={() => {
              setOpened({ kind: 'create', date: today, personIds: [person.id] });
            }}
          >
            <Plus size={17} />
            Interaction
          </Button>
        </div>
      </div>
      {interactions.data &&
        (view === 'list' ? (
          <InteractionList
            items={items}
            namesOf={namesOf}
            today={today}
            now={now}
            empty={`No interactions with ${person.name} yet.`}
            onOpen={open}
          />
        ) : (
          <Calendar
            dates={dates}
            today={today}
            items={items}
            namesOf={namesOf}
            now={now}
            onOpen={open}
            onCreate={(start, end) => {
              setOpened({ kind: 'create', date, start, end, personIds: [person.id] });
            }}
            onCreateAllDay={(day) => {
              setOpened({ kind: 'create', date: day, allDay: true, personIds: [person.id] });
            }}
          />
        ))}

      {opened && (
        <OpenInteraction
          opened={opened}
          onClose={() => {
            setOpened(null);
          }}
        />
      )}
      {editing?.kind === 'person' && <PersonDialog person={person} onClose={close} />}
      {editing?.kind === 'thought' && (
        <ThoughtDialog
          {...(editing.thought && { thought: editing.thought })}
          personIds={[person.id]}
          onClose={close}
        />
      )}
      {editing?.kind === 'feeling' && (
        <FeelingDialog
          {...(editing.feeling && { feeling: editing.feeling })}
          personIds={[person.id]}
          onClose={close}
        />
      )}
      {editing?.kind === 'delete' && (
        <Dialog title={`Delete ${person.name}`} onClose={close}>
          <p>
            Their notes and any interactions that were only with them will be deleted. Time entries,
            thoughts and feelings stay, without their name on them. This can’t be undone.
          </p>
          <ErrorNote error={remove.error} />
          <DialogActions>
            <Button onClick={close}>Cancel</Button>
            <Button
              variant="danger"
              disabled={remove.isPending}
              onClick={() => {
                remove.mutate(person.id, {
                  onSuccess: () => {
                    void navigate('/connect/people', { replace: true });
                  },
                });
              }}
            >
              Delete
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}
