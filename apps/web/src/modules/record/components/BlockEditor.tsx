import { BlockNoteSchema, defaultBlockSpecs } from '@blocknote/core';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import { useCreateBlockNote } from '@blocknote/react';
import { useEffect, useState } from 'react';
import { currentTheme } from '../../../shared/lib/theme';
import type { NoteBlock } from '../api/record-api';
import { useRecordApi } from '../hooks/record-context';
import s from '../record.module.css';

const ASSET = 'record-asset:';

// Only images can be uploaded, so the other file blocks are left out.
const { video, audio, file, ...blockSpecs } = defaultBlockSpecs;
const schema = BlockNoteSchema.create({ blockSpecs });

function useTheme() {
  const [theme, setTheme] = useState(currentTheme);
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setTheme(currentTheme());
    });
    observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    return () => {
      observer.disconnect();
    };
  }, []);
  return theme;
}

interface Props {
  noteId: string;
  blocks: NoteBlock[];
  onChange: (blocks: NoteBlock[]) => void;
}

/** The block editor. It reads `blocks` once, so mount it again to show different ones. */
export default function BlockEditor({ noteId, blocks, onChange }: Props) {
  const api = useRecordApi();
  const theme = useTheme();
  const editor = useCreateBlockNote({
    schema,
    ...(blocks.length > 0 && {
      initialContent: blocks as unknown as (typeof schema.PartialBlock)[],
    }),
    uploadFile: async (upload: File) => ASSET + (await api.uploadImage(noteId, upload)),
    resolveFileUrl: async (url: string) =>
      url.startsWith(ASSET)
        ? URL.createObjectURL(await api.getImage(url.slice(ASSET.length)))
        : url,
  });
  return (
    <div className={s.editor}>
      <BlockNoteView
        editor={editor}
        theme={theme}
        onChange={() => {
          onChange(editor.document);
        }}
      />
    </div>
  );
}
