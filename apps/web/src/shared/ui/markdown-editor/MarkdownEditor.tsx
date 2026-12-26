import {
  BlockNoteEditor,
  BlockNoteSchema,
  defaultBlockSpecs,
  defaultStyleSpecs,
} from '@blocknote/core';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import {
  DragHandleMenu,
  FormattingToolbar,
  FormattingToolbarController,
  getFormattingToolbarItems,
  RemoveBlockItem,
  SideMenu,
  SideMenuController,
  useCreateBlockNote,
  type SideMenuProps,
} from '@blocknote/react';
import { useState } from 'react';

// Only what markdown can hold, so that saving loses nothing: no colours, underline, alignment,
// toggles or uploads. Pictures already in the text are kept.
const { video, audio, file, toggleListItem, ...blockSpecs } = defaultBlockSpecs;
const { bold, italic, strike, code } = defaultStyleSpecs;
const schema = BlockNoteSchema.create({ blockSpecs, styleSpecs: { bold, italic, strike, code } });

const parse = (markdown: string) =>
  BlockNoteEditor.create({ schema }).tryParseMarkdownToBlocks(markdown);

const toolbarItems = getFormattingToolbarItems().filter(
  (item) => !/textAlign|color|underline/i.test(String(item.key)),
);

const Toolbar = () => <FormattingToolbar>{toolbarItems}</FormattingToolbar>;

const BlockMenu = () => (
  <DragHandleMenu>
    <RemoveBlockItem>Delete</RemoveBlockItem>
  </DragHandleMenu>
);
const Handle = (props: SideMenuProps) => <SideMenu {...props} dragHandleMenu={BlockMenu} />;

interface Props {
  /** Read once. Mount the editor again to show different text. */
  markdown: string;
  dark: boolean;
  onChange: (markdown: string) => void;
}

/** The block editor over a markdown text. It only reports changes the user made. */
export default function MarkdownEditor({ markdown, dark, onChange }: Props) {
  const [initial] = useState(() => parse(markdown));
  const editor = useCreateBlockNote({
    schema,
    ...(initial.length > 0 && { initialContent: initial }),
  });
  return (
    <BlockNoteView
      editor={editor}
      theme={dark ? 'dark' : 'light'}
      sideMenu={false}
      formattingToolbar={false}
      onChange={() => {
        onChange(editor.blocksToMarkdownLossy(editor.document));
      }}
    >
      <SideMenuController sideMenu={Handle} />
      <FormattingToolbarController formattingToolbar={Toolbar} />
    </BlockNoteView>
  );
}
