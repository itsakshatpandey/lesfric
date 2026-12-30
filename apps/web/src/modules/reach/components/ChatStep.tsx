import { useQuery } from '@tanstack/react-query';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { TextArea } from '../../../shared/ui/Field';
import type { ReachPrompt } from '../api/reach-api';
import s from '../reach.module.css';

/** A prompt to take to ChatGPT, and the box for what comes back. */
export function ChatStep({
  name,
  load,
  busy,
  error,
  action,
  onReply,
  nothing,
}: {
  /** What the prompt is for, so that another one isn't shown in its place. */
  name: string;
  load: () => Promise<ReachPrompt>;
  busy: boolean;
  error: Error | null;
  action: string;
  onReply: (reply: string) => void;
  /** Said when there is nothing to ask. */
  nothing?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [reply, setReply] = useState('');
  // Kept apart from Reach's other data, so that saving something doesn't change it halfway.
  const prompt = useQuery({
    queryKey: ['reach-prompt', name],
    queryFn: load,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  if (!prompt.data) {
    return prompt.error ? (
      <ErrorNote error={prompt.error} />
    ) : (
      <p className={s.quiet}>Writing the prompt…</p>
    );
  }
  const text = prompt.data.prompt;
  if (!text) return <p className={s.quiet}>{nothing ?? 'Nothing to ask.'}</p>;
  return (
    <div className={s.steps}>
      <div className={s.step}>
        <i>1</i>
        <div className={s.stack}>
          <b>Copy the prompt and send it to ChatGPT</b>
          <div className={s.row}>
            <Button
              variant={copied ? 'default' : 'primary'}
              onClick={() => {
                void navigator.clipboard.writeText(text).then(() => {
                  setCopied(true);
                });
              }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}{' '}
              {copied ? 'Copied' : 'Copy prompt'}
            </Button>
            <a className={s.link} href="https://chatgpt.com/" target="_blank" rel="noreferrer">
              Open ChatGPT <ExternalLink size={13} />
            </a>
          </div>
          <details>
            <summary>See the prompt</summary>
            <textarea className={s.prompt} readOnly rows={8} value={text} aria-label="Prompt" />
          </details>
        </div>
      </div>
      <div className={s.step}>
        <i>2</i>
        <div className={s.stack}>
          <b>Paste the whole answer here</b>
          <TextArea
            label="ChatGPT’s answer"
            rows={5}
            value={reply}
            onChange={(e) => {
              setReply(e.target.value);
            }}
          />
          <ErrorNote error={error} />
          <div className={s.row}>
            <Button
              variant="primary"
              disabled={busy || !reply.trim()}
              onClick={() => {
                onReply(reply);
              }}
            >
              {busy ? 'Reading…' : action}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
