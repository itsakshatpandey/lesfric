import { ArrowLeft, Clock, GraduationCap, MapPin, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { TextArea } from '../../../shared/ui/Field';
import type { ReachJob, ReachJobPatch } from '../api/reach-api';
import { Answers } from '../components/Answers';
import { ChatStep } from '../components/ChatStep';
import { Monogram } from '../components/Monogram';
import { OpenApplication } from '../components/OpenApplication';
import { Changes, DownloadPdf, ResumePanel, ResumeText } from '../components/ResumePanel';
import { SkillGaps } from '../components/SkillGaps';
import { StageControl } from '../components/StageControl';
import { experienceText, payText, placeText, SOURCES, verdictOf } from '../domain/filters';
import { ago } from '../domain/format';
import { askState, asksOf, isGap, label, states } from '../domain/skills';
import { APPLIED_STAGES } from '../domain/track';
import { useJob, useReachApi, useReachState, useSkills, useWrite } from '../hooks/queries';
import s from '../reach.module.css';

function Fit({ job }: { job: ReachJob }) {
  const api = useReachApi();
  const [asking, setAsking] = useState(false);
  const compare = useWrite((a, reply: string) => a.compareReply(reply));
  const fit = job.fit;
  return (
    <section className={s.card}>
      <h3>How it suits you</h3>
      {fit ? (
        <>
          <span>
            <b>{verdictOf(job).text}</b> · {fit.wants}
          </span>
          {fit.strengths.length > 0 && <span>Going for you: {fit.strengths.join(' · ')}</span>}
          {fit.gaps.length > 0 && <span>Also wanted: {fit.gaps.join(' · ')}</span>}
          {fit.stale && (
            <span className={s.quiet}>Your skills have changed since this was compared.</span>
          )}
        </>
      ) : (
        <span className={s.quiet}>Not compared yet</span>
      )}
      {(!fit || fit.stale) && job.description && !asking && (
        <Button
          onClick={() => {
            setAsking(true);
          }}
        >
          {fit ? 'Compare again' : 'Compare with my resume'}
        </Button>
      )}
      {asking && (
        <ChatStep
          name={`compare-${job.id}`}
          load={() => api.comparePrompt(job.id)}
          busy={compare.isPending}
          error={compare.error}
          action="Save the comparison"
          onReply={(reply) => {
            compare.mutate(reply, {
              onSuccess: () => {
                setAsking(false);
              },
            });
          }}
        />
      )}
    </section>
  );
}

function Paste({ job }: { job: ReachJob }) {
  const [text, setText] = useState('');
  const save = useWrite((api, patch: ReachJobPatch) => api.patchJob(job.id, patch));
  return (
    <div className={s.stack}>
      <p className={s.quiet}>
        This posting’s description couldn’t be read. Paste it here to see the skills it asks for.
      </p>
      <TextArea
        label="Description"
        rows={8}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
        }}
      />
      <ErrorNote error={save.error} />
      <Button
        disabled={!text.trim() || save.isPending}
        onClick={() => {
          save.mutate({ description: text });
        }}
      >
        Save description
      </Button>
    </div>
  );
}

/** What the interviewer has in front of them. */
function WhatTheyHave({ job, all }: { job: ReachJob; all: ReturnType<typeof states> }) {
  const resume = job.resume;
  const soon = job.stage === 'test' || job.stage === 'interview';
  const lacking = (asksOf(job) ?? []).filter((a) => a.need === 'must' && isGap(askState(all, a)));
  return (
    <section className={s.card}>
      <h2>{soon ? 'Before your interview' : 'What they have'}</h2>
      {soon && lacking.length > 0 && (
        <span>They ask for, and your resume doesn’t show: {lacking.map(label).join(', ')}</span>
      )}
      {resume ? (
        <>
          <span className={s.quiet}>
            {resume.general ? 'Your general resume' : 'The resume tailored to this job'}
          </span>
          <div className={s.row}>
            <DownloadPdf id={resume.id} />
          </div>
          <details>
            <summary>The resume sent</summary>
            <ResumeText resume={resume} />
          </details>
          <Changes resume={resume} />
          {resume.jobDescription && (
            <details>
              <summary>The description as it was</summary>
              <p className={s.text}>{resume.jobDescription}</p>
            </details>
          )}
        </>
      ) : (
        <span className={s.quiet}>No resume was saved for this one.</span>
      )}
    </section>
  );
}

export function JobPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const job = useJob(id);
  const skills = useSkills();
  const state = useReachState();
  const all = useMemo(() => states(skills.data), [skills.data]);
  const change = useWrite((api, patch: ReachJobPatch) => api.patchJob(id, patch));
  if (!job.data) {
    return job.error ? <ErrorNote error={job.error} /> : <p className={s.quiet}>Loading…</p>;
  }
  const data = job.data;
  const verdict = verdictOf(data);
  const sent = APPLIED_STAGES.some((stage) => stage === data.stage);
  const ready = state.data?.profileReady ?? false;
  const answered = () => {
    const next = new URLSearchParams(params);
    next.delete('applied');
    setParams(next, { replace: true });
  };
  return (
    <div className={s.stack}>
      <Link className={s.back} to="/reach">
        <ArrowLeft size={14} /> All jobs
      </Link>
      <header className={s.head}>
        <Monogram name={data.companyName} />
        <div className={s.about}>
          <span className={s.company}>
            {data.companyName}
            {data.top && <span className={s.top}>Top company</span>}
          </span>
          <h1>{data.title}</h1>
          <ul className={s.facts}>
            <li>
              <MapPin size={14} /> {placeText(data)}
            </li>
            <li>
              <GraduationCap size={15} /> {experienceText(data)}
            </li>
            <li>
              <Wallet size={14} /> {payText(data)}
            </li>
            <li>
              <Clock size={14} /> {data.postedAt ? 'Posted' : 'First seen'}{' '}
              {ago(data.postedAt ?? data.firstSeenAt)}
            </li>
          </ul>
          <span className={s.quiet}>
            {data.reasons.join(' · ')} · found through {SOURCES[data.origin]}
          </span>
        </div>
        <span className={s.verdict} data-tone={verdict.tone}>
          {verdict.text}
        </span>
      </header>
      {data.closedAt && <span className={s.warn}>This posting has closed.</span>}
      {!sent && params.get('applied') === '1' && (
        <div className={s.card}>
          <div className={s.row}>
            <span className={s.grow}>Mark as applied?</span>
            <Button
              variant="primary"
              onClick={() => {
                change.mutate({ stage: 'applied' });
                answered();
              }}
            >
              Yes, I applied
            </Button>
            <Button variant="ghost" onClick={answered}>
              Not yet
            </Button>
          </div>
        </div>
      )}
      <div className={s.row}>
        {!sent && !data.closedAt && <OpenApplication job={data} />}
        {!sent && (
          <Button
            disabled={change.isPending}
            onClick={() => {
              change.mutate({ stage: 'applied' });
            }}
          >
            I applied
          </Button>
        )}
        <a className={s.link} href={data.url} target="_blank" rel="noreferrer">
          See the posting
        </a>
      </div>
      <ErrorNote error={change.error ?? skills.error} />
      {sent && <WhatTheyHave job={data} all={all} />}
      <div className={s.columns}>
        <section className={s.card}>
          {data.description ? (
            <div className={s.text}>{data.description}</div>
          ) : (
            <Paste job={data} />
          )}
        </section>
        <div className={s.stack}>
          <SkillGaps job={data} all={all} ready={ready} />
          <Fit job={data} />
          {!sent && <ResumePanel job={data} />}
          {data.resume && <Answers resume={data.resume} />}
          <StageControl key={data.id} job={data} />
        </div>
      </div>
    </div>
  );
}
