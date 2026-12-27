// The note editor on its own, for the Android app to show in a WebView. It talks to the app
// only through `window.Android` (out) and `window.lesfric` (in). Built by vite.editor.config.ts.
import { BlockNoteSchema, defaultBlockSpecs } from '@blocknote/core';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import { useCreateBlockNote } from '@blocknote/react';
import { createRoot } from 'react-dom/client';
import MarkdownEditor from '../shared/ui/markdown-editor/MarkdownEditor';
import './editor.css';

interface AndroidBridge {
  ready(): void;
  changed(blocks: string): void;
  upload(request: number, dataUrl: string): void;
  image(request: number, assetId: string): void;
  /** How tall the page is, and where the cursor is in it, both in CSS pixels. */
  size(height: number): void;
  caret(top: number, bottom: number): void;
}

declare global {
  interface Window {
    Android: AndroidBridge;
    lesfric: {
      load(blocks: string, dark: boolean): void;
      /** For a note kept as markdown: `changed` then reports markdown too. */
      loadMarkdown(markdown: string, dark: boolean): void;
      answer(request: number, value: string | null): void;
      /** Null until a text has been loaded, so that an empty page is never saved over it. */
      document(): string | null;
    };
  }
}

const ASSET = 'record-asset:';

// The same blocks as the web app's editor.
const { video, audio, file, ...blockSpecs } = defaultBlockSpecs;
const schema = BlockNoteSchema.create({ blockSpecs });

const waiting = new Map<number, (value: string | null) => void>();
let requests = 0;
const ask = (send: (request: number) => void) =>
  new Promise<string>((resolve, reject) => {
    const request = ++requests;
    waiting.set(request, (value) => {
      if (value === null) reject(new Error('The picture could not be transferred'));
      else resolve(value);
    });
    send(request);
  });

const dataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result as string);
    };
    reader.onerror = () => {
      reject(new Error('Could not read the picture'));
    };
    reader.readAsDataURL(blob);
  });

let current: string | null = null;

function Editor({ blocks, dark }: { blocks: unknown[]; dark: boolean }) {
  const editor = useCreateBlockNote({
    schema,
    ...(blocks.length > 0 && { initialContent: blocks as (typeof schema.PartialBlock)[] }),
    uploadFile: async (upload: File) => {
      const data = await dataUrl(upload);
      return (
        ASSET +
        (await ask((r) => {
          window.Android.upload(r, data);
        }))
      );
    },
    resolveFileUrl: async (url: string) =>
      url.startsWith(ASSET)
        ? ask((r) => {
            window.Android.image(r, url.slice(ASSET.length));
          })
        : url,
  });
  return (
    <BlockNoteView
      editor={editor}
      theme={dark ? 'dark' : 'light'}
      onChange={() => {
        current = JSON.stringify(editor.document);
        window.Android.changed(current);
      }}
    />
  );
}

const root = createRoot(document.getElementById('root') as HTMLElement);
let generation = 0;

window.lesfric = {
  load(blocks, dark) {
    current = blocks;
    document.body.dataset.theme = dark ? 'dark' : 'light';
    root.render(<Editor key={++generation} blocks={JSON.parse(blocks) as unknown[]} dark={dark} />);
  },
  loadMarkdown(markdown, dark) {
    current = markdown;
    document.body.dataset.theme = dark ? 'dark' : 'light';
    // Inside a page of the app, which does the scrolling: the editor is as tall as its text.
    document.body.dataset.inline = 'true';
    root.render(
      <MarkdownEditor
        key={++generation}
        markdown={markdown}
        dark={dark}
        onChange={(next) => {
          current = next;
          window.Android.changed(next);
        }}
      />,
    );
  },
  answer(request, value) {
    waiting.get(request)?.(value);
    waiting.delete(request);
  },
  document: () => current,
};

new ResizeObserver(() => {
  window.Android.size(document.body.scrollHeight);
}).observe(document.body);

document.addEventListener('selectionchange', () => {
  const selection = document.getSelection();
  if (!selection?.focusNode || document.body.dataset.inline !== 'true') return;
  // An empty line has no text to measure, so fall back to the element the cursor is in.
  let box = selection.getRangeAt(0).getBoundingClientRect();
  const node = selection.focusNode;
  if (!box.height)
    box = (
      node instanceof Element ? node : (node.parentElement ?? document.body)
    ).getBoundingClientRect();
  window.Android.caret(box.top, box.bottom);
});

window.Android.ready();
