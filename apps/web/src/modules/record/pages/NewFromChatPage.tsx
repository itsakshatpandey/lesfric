import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../../shared/ui/Button';
import { ErrorNote } from '../../../shared/ui/ErrorNote';
import { Select, TextArea, TextField } from '../../../shared/ui/Field';
import { inTreeOrder, noteName } from '../domain/tree';
import { useNotes, useRefreshRecord } from '../hooks/queries';
import { useRecordApi } from '../hooks/record-context';
import s from '../record.module.css';

export function NewFromChatPage() {
  const api = useRecordApi();
  const navigate = useNavigate();
  const refresh = useRefreshRecord();
  const notes = useNotes();
  const [params] = useSearchParams();
  const [noteId, setNoteId] = useState(params.get('target') ?? '');
  const [startFrom, setStartFrom] = useState('');
  const [instruction, setInstruction] = useState('');
  const [conversation, setConversation] = useState('');

  const make = useMutation({
    mutationFn: () =>
      api.createJob({
        targetNoteId: noteId || null,
        startFrom: startFrom.trim() || null,
        instruction: instruction.trim() || null,
        conversation: conversation.trim() || null,
      }),
    onSuccess: async (job) => {
      await refresh();
      void navigate(`/record/jobs/${job.id}`);
    },
  });

  const options = [
    { value: '', label: 'A new note' },
    ...inTreeOrder(notes.data ?? []).map(({ note, depth }) => ({
      value: note.id,
      label: `${'\u00a0\u00a0'.repeat(depth)}${noteName(note)}`,
    })),
  ];

  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        make.mutate();
      }}
    >
      <h2>Notes from a chat</h2>
      <p className={s.quiet}>
        You get a prompt to paste into the chat. Then you bring the reply back here.
      </p>
      <Select label="Build on" searchable value={noteId} options={options} onChange={setNoteId} />
      <TextField
        label="Start from (optional)"
        value={startFrom}
        maxLength={300}
        placeholder="The first words of a message in the chat"
        onChange={(e) => {
          setStartFrom(e.target.value);
        }}
      />
      <TextField
        label="Anything to add? (optional)"
        value={instruction}
        maxLength={1000}
        placeholder="focus on deadlocks"
        onChange={(e) => {
          setInstruction(e.target.value);
        }}
      />
      <details>
        <summary>The conversation is somewhere else</summary>
        <TextArea
          label="Paste it here, and the prompt will carry it into a new chat"
          rows={8}
          maxLength={100000}
          value={conversation}
          onChange={(e) => {
            setConversation(e.target.value);
          }}
        />
      </details>
      <ErrorNote error={make.error} />
      <Button type="submit" variant="primary" disabled={make.isPending}>
        Make the prompt
      </Button>
    </form>
  );
}
