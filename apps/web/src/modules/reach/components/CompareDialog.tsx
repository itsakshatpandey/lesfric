import { useState } from 'react';
import { Button } from '../../../shared/ui/Button';
import { Dialog, DialogActions } from '../../../shared/ui/Dialog';
import { plural } from '../domain/format';
import { useReachApi, useReachState, useWrite } from '../hooks/queries';
import s from '../reach.module.css';
import { ChatStep } from './ChatStep';

/** Compares the waiting jobs with the resume, a batch at a time. */
export function CompareDialog({ onClose }: { onClose: () => void }) {
  const api = useReachApi();
  const waiting = useReachState().data?.ai.waiting ?? 0;
  const [round, setRound] = useState(1);
  const [done, setDone] = useState<number | null>(null);
  const read = useWrite((a, reply: string) => a.compareReply(reply));
  return (
    <Dialog title="Compare jobs with your resume" onClose={onClose}>
      {done === null ? (
        <>
          <p className={s.quiet}>
            ChatGPT reads your resume beside the next jobs and says which ones suit you. Each prompt
            covers up to 20, best and newest first.
          </p>
          <ChatStep
            key={round}
            name={`compare-${String(round)}`}
            load={() => api.comparePrompt()}
            busy={read.isPending}
            error={read.error}
            action="Save the comparison"
            nothing="Every job here has been compared."
            onReply={(reply) => {
              read.mutate(reply, {
                onSuccess: (result) => {
                  setDone(result.done);
                },
              });
            }}
          />
        </>
      ) : (
        <>
          <p>
            {plural(done, 'job')} compared.{' '}
            {waiting > 0 ? `${String(waiting)} still to go.` : 'That was all of them.'}
          </p>
          <DialogActions>
            {waiting > 0 && (
              <Button
                onClick={() => {
                  setDone(null);
                  setRound(round + 1);
                }}
              >
                Do the next batch
              </Button>
            )}
            <Button variant="primary" onClick={onClose}>
              See the jobs
            </Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
