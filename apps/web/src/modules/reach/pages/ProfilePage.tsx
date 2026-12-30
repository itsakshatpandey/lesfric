import { useMutation } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select, TextArea, TextField } from '../../../shared/ui/Field';
import type { ReachProfile } from '../api/reach-api';
import { ChatStep } from '../components/ChatStep';
import { SkillSetDialog } from '../components/SkillSetDialog';
import { useProfile, useReachApi, useSkills, useWrite } from '../hooks/queries';
import s from '../reach.module.css';

type Item = ReachProfile['items'][number];

const uid = () => crypto.randomUUID();
const at = <T,>(list: T[], index: number, value: T) =>
  list.map((x, i) => (i === index ? value : x));
const without = <T,>(list: T[], index: number) => list.filter((_, i) => i !== index);

function Field({
  label,
  value,
  onChange,
  type,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <TextField
      label={label}
      type={type ?? 'text'}
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
      }}
    />
  );
}

function Remove({ what, onClick }: { what: string; onClick: () => void }) {
  return (
    <Button icon variant="ghost" aria-label={`Remove ${what}`} title="Remove" onClick={onClick}>
      <Trash2 size={15} />
    </Button>
  );
}

function ItemForm({
  item,
  check,
  onChange,
  onRemove,
}: {
  item: Item;
  check: string[];
  onChange: (item: Item) => void;
  onRemove: () => void;
}) {
  const set = (patch: Partial<Item>) => {
    onChange({ ...item, ...patch });
  };
  const doubtful = item.bullets.filter((b) => check.includes(b.text));
  return (
    <section className={`${s.card ?? ''} ${doubtful.length ? (s.needs ?? '') : ''}`}>
      <div className={s.row}>
        <b className={s.grow}>{item.title || 'New entry'}</b>
        <Remove what={item.title || 'entry'} onClick={onRemove} />
      </div>
      <Select
        label="Kind"
        value={item.kind}
        options={[
          { value: 'experience', label: 'Experience' },
          { value: 'project', label: 'Project' },
          { value: 'other', label: 'Other' },
        ]}
        onChange={(kind) => {
          set({ kind });
        }}
      />
      <Field
        label="Title"
        value={item.title}
        onChange={(title) => {
          set({ title });
        }}
      />
      <Field
        label="Organisation"
        value={item.organisation}
        onChange={(organisation) => {
          set({ organisation });
        }}
      />
      <Field
        label="Line under it"
        value={item.subtitle}
        onChange={(subtitle) => {
          set({ subtitle });
        }}
      />
      <Field
        label="Dates"
        value={item.dates}
        onChange={(dates) => {
          set({ dates });
        }}
      />
      <Field
        label="Stack"
        value={item.stack}
        onChange={(stack) => {
          set({ stack });
        }}
      />
      <TextArea
        label="Points, one per line"
        rows={Math.max(3, item.bullets.length * 2)}
        value={item.bullets.map((b) => b.text).join('\n')}
        onChange={(e) => {
          set({
            bullets: e.target.value
              .split('\n')
              .slice(0, 12)
              .map((text, i) => ({ id: item.bullets[i]?.id ?? uid(), text })),
          });
        }}
      />
      {doubtful.map((b) => (
        <span key={b.id} className={s.warn}>
          Check this against your resume: “{b.text}”
        </span>
      ))}
    </section>
  );
}

const clean = (p: ReachProfile): ReachProfile => ({
  ...p,
  items: p.items
    .filter((i) => i.title.trim())
    .map((i) => ({ ...i, bullets: i.bullets.filter((b) => b.text.trim()) })),
  skills: p.skills.map((g) => ({ ...g, items: g.items.map((x) => x.trim()).filter(Boolean) })),
  contact: { ...p.contact, links: p.contact.links.filter((l) => l.url.trim()) },
  answers: p.answers.filter((a) => a.question.trim()),
});

function Editor({ initial }: { initial: ReachProfile }) {
  const api = useReachApi();
  const skills = useSkills();
  const [profile, setProfile] = useState(initial);
  const [pasted, setPasted] = useState('');
  const [reading, setReading] = useState(false);
  const [check, setCheck] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState(false);
  const save = useWrite((a, value: ReachProfile) => a.saveProfile(value));
  const read = useMutation({
    mutationFn: (reply: string) => api.importProfile(pasted, reply),
    onSuccess: ({ draft, check: doubtful }) => {
      setProfile(draft);
      setCheck(doubtful);
      setDirty(true);
      setReading(false);
    },
  });
  const set = (patch: Partial<ReachProfile>) => {
    setProfile({ ...profile, ...patch });
    setDirty(true);
  };
  const contact = (patch: Partial<ReachProfile['contact']>) => {
    set({ contact: { ...profile.contact, ...patch } });
  };
  const add = (kind: Item['kind']) => {
    const item = {
      id: uid(),
      kind,
      title: '',
      organisation: '',
      subtitle: '',
      dates: '',
      stack: '',
      bullets: [],
    };
    set({ items: [...profile.items, item] });
  };
  const submit = () => {
    const first = !initial.items.length;
    const value = clean(profile);
    setProfile(value);
    save.mutate(value, {
      onSuccess: () => {
        setDirty(false);
        setCheck([]);
        if (first && value.items.length) setAsking(true);
      },
    });
  };
  return (
    <div className={s.stack}>
      <p className={s.quiet}>
        Tailoring only uses what is written here, so include everything true, even if it doesn’t fit
        on one page.
      </p>
      <details className={s.card} open={!initial.items.length}>
        <summary>Paste your resume to fill the form</summary>
        <TextArea
          label="The text of your resume"
          rows={8}
          value={pasted}
          onChange={(e) => {
            setPasted(e.target.value);
            setReading(false);
          }}
        />
        {reading ? (
          <ChatStep
            name="import"
            load={() => api.importPrompt(pasted)}
            busy={read.isPending}
            error={read.error}
            action="Fill the form"
            onReply={(reply) => {
              read.mutate(reply);
            }}
          />
        ) : (
          <Button
            disabled={pasted.trim().length < 100}
            onClick={() => {
              setReading(true);
            }}
          >
            Make the prompt
          </Button>
        )}
        <span className={s.quiet}>Nothing is saved until you press Save.</span>
      </details>
      <section className={s.card}>
        <h3>Contact</h3>
        <Field
          label="First name"
          value={profile.contact.firstName}
          onChange={(firstName) => {
            contact({ firstName });
          }}
        />
        <Field
          label="Last name"
          value={profile.contact.lastName}
          onChange={(lastName) => {
            contact({ lastName });
          }}
        />
        <Field
          label="Email"
          type="email"
          value={profile.contact.email}
          onChange={(email) => {
            contact({ email });
          }}
        />
        <Field
          label="Phone"
          value={profile.contact.phone}
          onChange={(phone) => {
            contact({ phone });
          }}
        />
        <Field
          label="City"
          value={profile.contact.city}
          onChange={(city) => {
            contact({ city });
          }}
        />
        {profile.contact.links.map((link, i) => (
          <div key={i} className={s.row}>
            <Field
              label="Label"
              value={link.label}
              onChange={(label) => {
                contact({ links: at(profile.contact.links, i, { ...link, label }) });
              }}
            />
            <div className={s.grow}>
              <Field
                label="Link"
                type="url"
                value={link.url}
                onChange={(url) => {
                  contact({ links: at(profile.contact.links, i, { ...link, url }) });
                }}
              />
            </div>
            <Remove
              what="link"
              onClick={() => {
                contact({ links: without(profile.contact.links, i) });
              }}
            />
          </div>
        ))}
        <Button
          variant="ghost"
          onClick={() => {
            contact({ links: [...profile.contact.links, { label: '', url: '' }] });
          }}
        >
          <Plus size={15} /> Add a link
        </Button>
      </section>
      <section className={s.card}>
        <h3>Education</h3>
        {profile.education.map((e, i) => {
          const change = (patch: Partial<typeof e>) => {
            set({ education: at(profile.education, i, { ...e, ...patch }) });
          };
          return (
            <div key={e.id} className={s.stack}>
              <Field
                label="School"
                value={e.school}
                onChange={(school) => {
                  change({ school });
                }}
              />
              <Field
                label="Degree"
                value={e.degree}
                onChange={(degree) => {
                  change({ degree });
                }}
              />
              <Field
                label="Dates"
                value={e.dates}
                onChange={(dates) => {
                  change({ dates });
                }}
              />
              <Field
                label="Detail"
                value={e.detail}
                onChange={(detail) => {
                  change({ detail });
                }}
              />
              <Remove
                what="school"
                onClick={() => {
                  set({ education: without(profile.education, i) });
                }}
              />
            </div>
          );
        })}
        <Button
          variant="ghost"
          onClick={() => {
            set({
              education: [
                ...profile.education,
                { id: uid(), school: '', degree: '', dates: '', detail: '' },
              ],
            });
          }}
        >
          <Plus size={15} /> Add education
        </Button>
      </section>
      {profile.items.map((item, i) => (
        <ItemForm
          key={item.id}
          item={item}
          check={check}
          onChange={(value) => {
            set({ items: at(profile.items, i, value) });
          }}
          onRemove={() => {
            set({ items: without(profile.items, i) });
          }}
        />
      ))}
      <div className={s.row}>
        <Button
          onClick={() => {
            add('experience');
          }}
        >
          <Plus size={15} /> Experience
        </Button>
        <Button
          onClick={() => {
            add('project');
          }}
        >
          <Plus size={15} /> Project
        </Button>
      </div>
      <section className={s.card}>
        <h3>Skills, as your resume lists them</h3>
        {profile.skills.map((g, i) => (
          <div key={g.id} className={s.row}>
            <Field
              label="Group"
              value={g.group}
              onChange={(group) => {
                set({ skills: at(profile.skills, i, { ...g, group }) });
              }}
            />
            <div className={s.grow}>
              <Field
                label="Skills, commas between"
                value={g.items.join(',')}
                onChange={(text) => {
                  set({ skills: at(profile.skills, i, { ...g, items: text.split(',') }) });
                }}
              />
            </div>
            <Remove
              what="group"
              onClick={() => {
                set({ skills: without(profile.skills, i) });
              }}
            />
          </div>
        ))}
        <Button
          variant="ghost"
          onClick={() => {
            set({ skills: [...profile.skills, { id: uid(), group: '', items: [] }] });
          }}
        >
          <Plus size={15} /> Add a group
        </Button>
      </section>
      <section className={s.card}>
        <h3>Saved answers</h3>
        <span className={s.quiet}>Used to fill the same question next time.</span>
        {profile.answers.map((a, i) => (
          <div key={a.id} className={s.stack}>
            <Field
              label="Question"
              value={a.question}
              onChange={(question) => {
                set({ answers: at(profile.answers, i, { ...a, question }) });
              }}
            />
            <TextArea
              label="Answer"
              rows={2}
              value={a.answer}
              onChange={(e) => {
                set({ answers: at(profile.answers, i, { ...a, answer: e.target.value }) });
              }}
            />
            <Remove
              what="answer"
              onClick={() => {
                set({ answers: without(profile.answers, i) });
              }}
            />
          </div>
        ))}
        <Button
          variant="ghost"
          onClick={() => {
            set({ answers: [...profile.answers, { id: uid(), question: '', answer: '' }] });
          }}
        >
          <Plus size={15} /> Add an answer
        </Button>
      </section>
      <ErrorNote error={save.error} />
      <div className={s.row}>
        <Button variant="primary" disabled={save.isPending || !dirty} onClick={submit}>
          {save.isPending ? 'Saving…' : dirty ? 'Save' : 'Saved'}
        </Button>
        <Preview disabled={dirty || !profile.items.length} />
      </div>
      {asking && skills.data && (
        <SkillSetDialog
          skills={skills.data}
          onClose={() => {
            setAsking(false);
          }}
        />
      )}
    </div>
  );
}

/** How the whole profile looks as a PDF. */
function Preview({ disabled }: { disabled: boolean }) {
  const api = useReachApi();
  const show = useMutation({
    mutationFn: async (tab: Window | null) => {
      const { blob } = await api.previewPdf();
      const url = URL.createObjectURL(blob);
      if (tab) tab.location.href = url;
      else location.assign(url);
    },
  });
  return (
    <>
      <Button
        disabled={disabled || show.isPending}
        onClick={() => {
          show.mutate(window.open('about:blank', '_blank'));
        }}
      >
        {show.isPending ? 'Preparing…' : 'Preview PDF'}
      </Button>
      <ErrorNote error={show.error} />
    </>
  );
}

export function ProfilePage() {
  const profile = useProfile();
  if (!profile.data) {
    return profile.error ? (
      <ErrorNote error={profile.error} />
    ) : (
      <p className={s.quiet}>Loading…</p>
    );
  }
  return <Editor initial={profile.data} />;
}
