import { ArrowRight, Brain } from 'lucide-react';
import { Link } from 'react-router';
import { useCardSession } from '../hooks/queries';
import s from '../revise.module.css';

/** What is waiting to be revised. Nothing at all when nothing is due. */
export function ReviseNotice() {
  const session = useCardSession();
  const count = session.data?.cards.length ?? 0;
  if (count === 0) return null;
  const all = session.data?.due ?? count;
  return (
    <Link to="/record/revise" className={s.notice}>
      <Brain size={18} />
      <span>
        <b>Revise</b> · {count} {count === 1 ? 'question' : 'questions'}, about{' '}
        {Math.max(1, Math.round(count / 2))} min{all > count && ` (${String(all)} waiting)`}
      </span>
      <ArrowRight size={16} />
    </Link>
  );
}
