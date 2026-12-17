import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import s from './markdown.module.css';

const plugins = [remarkGfm];

/** Renders markdown. Raw HTML in the source is not rendered. */
export function Markdown({ source }: { source: string }) {
  return (
    <div className={s.markdown}>
      <ReactMarkdown remarkPlugins={plugins}>{source}</ReactMarkdown>
    </div>
  );
}
