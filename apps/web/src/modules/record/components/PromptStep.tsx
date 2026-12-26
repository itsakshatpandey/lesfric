import { useMutation } from '@tanstack/react-query';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { TextArea } from '../../../shared/ui/Field';
import type { Job } from '../api/record-api';
import { useRefreshRecord } from '../hooks/queries';
import { useRecordApi } from '../hooks/record-context';
import s from '../record.module.css';

/** The prompt to take to the chat, and the box for what comes back. */
export function PromptStep({ job }: { job: Job }) {
  const api = useRecordApi();
  const refresh = useRefreshRecord();
  const [copied, setCopied] = useState(false);
  const [reply, setReply] = useState('');
  const read = useMutation({
    mutationFn: () => api.replyToJob(job.id, reply),
    onSuccess: refresh,
  });

  return (
    <>
      <p>
        <b>1.</b> Copy this prompt and send it in your ChatGPT chat.
      </p>
      <textarea className={s.prompt} readOnly value={job.prompt} rows={6} aria-label="Prompt" />
      <Button
        onClick={() => {
          void navigator.clipboard.writeText(job.prompt).then(() => {
            setCopied(true);
          });
        }}
      >
        {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copied' : 'Copy prompt'}
      </Button>
      <p>
        <b>2.</b> When it has finished, press the Copy button under the reply and paste it here.
      </p>
      <TextArea
        label="ChatGPT's reply"
        rows={10}
        value={reply}
        onChange={(e) => {
          setReply(e.target.value);
        }}
      />
      <ErrorNote error={read.error} />
      <Button
        variant="primary"
        disabled={read.isPending || !reply.trim()}
        onClick={() => {
          read.mutate();
        }}
      >
        Read the reply
      </Button>
    </>
  );
}
