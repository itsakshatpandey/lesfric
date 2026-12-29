import { PersonStats } from '../../../stats';
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { Photos } from '../../album';
import { addDays, shortDate, todayIn } from '../../../../shared/lib/dates';
import { ApiError } from '../../../../shared/http/client';
import { Button } from '../../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../../shared/ui/Dialog';
import { ErrorNote } from '../../../../shared/ui/ErrorNote';
import type { Interaction, Person } from '../api/connect-api';
import { Avatar } from '../components/Avatar';
import { Calendar } from '../components/Calendar';
import { DocumentEditor } from '../components/DocumentEditor';
import { InteractionList } from '../components/InteractionList';
import { OpenInteraction, openingFor, type Opened } from '../components/OpenInteraction';
import { BeforeYouMeet } from '../components/BeforeYouMeet';
import { PersonDialog } from '../components/PersonDialog';
import { Segmented } from '../components/Segmented';
import { birthday, daysAgo, duration, weekStart } from '../domain/format';
import { useConnectDeps } from '../hooks/connect-context';
import {
  useDeletePerson,
  useInteractionsWith,
  useNow,
  usePeople,
  usePerson,
  useTemplate,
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

type Editing = 'person' | 'delete';

const views = ['list', 'calendar'] as const;

function Profile({ person }: { person: Person }) {
  const { timezone, Impressions, UsualFeeling } = useConnectDeps();
  const navigate = useNavigate();
  const now = useNow(30_000);
  const today = todayIn(timezone);
  const people = usePeople();
  const interactions = useInteractionsWith(person.id);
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
              setEditing('person');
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
              setEditing('delete');
            }}
          >
            <Trash2 size={17} />
          </Button>
        </div>
      </div>
      <ErrorNote error={interactions.error} />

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
          <b>
            <UsualFeeling personId={person.id} />
          </b>
        </div>
      </div>

      <BeforeYouMeet person={person} interactions={items} today={today} />

      <div className={s.split}>
        <div className={s.stack}>
          <Photos kind="person" targetId={person.id} />
          <DocumentEditor
            key={person.id}
            title="Notes"
            boxed
            value={person.document}
            onSave={(document) => update.mutateAsync({ id: person.id, patch: { document } })}
            tools={(replace, text) =>
              !text.trim() &&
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
        <Impressions personId={person.id} name={person.name} />
      </div>

      <PersonStats personId={person.id} />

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
      {editing === 'person' && <PersonDialog person={person} onClose={close} />}
      {editing === 'delete' && (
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
