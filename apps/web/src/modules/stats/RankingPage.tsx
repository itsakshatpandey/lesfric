import { StatPanels } from './StatPanels';
import s from './stats.module.css';

/** Everyone, sorted by how your mood changed around them. */
export function RankingPage() {
  return (
    <>
      <h1 className={`${s.title ?? ''} rise`}>Who moves your mood</h1>
      <p className={s.hint}>
        Each day you saw someone, the feeling closest after is compared with your average over the
        week before. Days with several people are shared out by time together, and with only a few
        days the number stays near zero. Zero is an ordinary day with people, and each name says how
        sure it is.
      </p>
      <StatPanels section="ranking" full />
    </>
  );
}
