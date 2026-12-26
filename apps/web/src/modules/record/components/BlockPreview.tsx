import type { NoteBlock } from '../api/record-api';
import s from '../record.module.css';

function inline(content: unknown): React.ReactNode {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map((item, i) => <span key={i}>{inline(item)}</span>);
  }
  if (typeof content !== 'object' || content === null) return null;
  const item = content as { text?: string; content?: unknown; styles?: Record<string, boolean> };
  if (typeof item.text !== 'string') return inline(item.content);
  let out: React.ReactNode = item.text;
  if (item.styles?.['code']) out = <code>{out}</code>;
  if (item.styles?.['bold']) out = <strong>{out}</strong>;
  if (item.styles?.['italic']) out = <em>{out}</em>;
  return out;
}

function One({ block }: { block: NoteBlock }) {
  const children = block.children?.length ? (
    <div className={s.nested}>
      <BlockPreview blocks={block.children} />
    </div>
  ) : null;
  const rows = (block.content as { rows?: { cells: unknown[] }[] } | undefined)?.rows;
  let body: React.ReactNode;
  if (block.type === 'heading') body = <h4>{inline(block.content)}</h4>;
  else if (block.type === 'codeBlock') body = <pre>{inline(block.content)}</pre>;
  else if (block.type === 'quote') body = <blockquote>{inline(block.content)}</blockquote>;
  else if (block.type === 'divider') body = <hr />;
  else if (block.type === 'table') {
    body = (
      <table>
        <tbody>
          {rows?.map((row, i) => (
            <tr key={i}>
              {row.cells.map((cell, j) => (
                <td key={j}>{inline(cell)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  } else {
    const marks: Record<string, string> = {
      bulletListItem: '•',
      numberedListItem: '–',
      checkListItem: '☐',
      toggleListItem: '▸',
    };
    const mark = marks[block.type];
    body = (
      <p>
        {mark && <span className={s.mark}>{mark} </span>}
        {inline(block.content)}
      </p>
    );
  }
  return (
    <>
      {body}
      {children}
    </>
  );
}

/** A read-only look at proposed blocks. */
export function BlockPreview({ blocks }: { blocks: NoteBlock[] }) {
  return (
    <div className={s.preview}>
      {blocks.map((block) => (
        <One key={block.id} block={block} />
      ))}
    </div>
  );
}
