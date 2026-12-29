import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import type { ReachJob } from '../api/reach-api';
import { pack } from '../domain/pack';
import { useReachApi } from '../hooks/queries';
import s from '../reach.module.css';
import { download } from './download';

const base64 = async (blob: Blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
};

/** Resolves true when the extension says it has the pack. */
const handOver = (value: object) =>
  new Promise<boolean>((resolve) => {
    const done = (ok: boolean) => {
      window.removeEventListener('message', heard);
      clearTimeout(timer);
      resolve(ok);
    };
    const heard = (event: MessageEvent) => {
      const data = event.data as { source?: string; type?: string } | null;
      if (
        event.source === window &&
        data?.source === 'lesfric-ext' &&
        data.type === 'reach:ready'
      ) {
        done(true);
      }
    };
    const timer = setTimeout(() => {
      done(false);
    }, 500);
    window.addEventListener('message', heard);
    window.postMessage({ source: 'lesfric', type: 'reach:pack', pack: value }, location.origin);
  });

export function OpenApplication({ job }: { job: ReachJob }) {
  const api = useReachApi();
  const [missing, setMissing] = useState(false);
  const open = useMutation({
    mutationFn: async (tab: Window | null) => {
      const profile = await api.profile();
      const file = job.resume ? await api.pdf(job.resume.id) : null;
      const value = pack(
        job,
        job.resume,
        profile,
        file && { name: file.name, base64: await base64(file.blob) },
        location.origin,
      );
      const taken = await handOver(value);
      setMissing(!taken);
      if (!taken && file) download(file.blob, file.name);
      if (tab) tab.location.href = job.applyUrl;
      else location.assign(job.applyUrl);
    },
  });
  return (
    <>
      <Button
        variant="primary"
        disabled={open.isPending}
        onClick={() => {
          // Opened at once, or the browser would block it as a pop-up after the waiting.
          const tab = window.open('about:blank', '_blank');
          if (tab) tab.opener = null;
          open.mutate(tab);
        }}
      >
        {open.isPending ? 'Preparing…' : 'Open application'}
      </Button>
      {missing && (
        <span className={s.quiet}>
          Your resume was downloaded. Install the extension in apps/extension to have forms filled
          in (see its README).
        </span>
      )}
      <ErrorNote error={open.error} />
    </>
  );
}
