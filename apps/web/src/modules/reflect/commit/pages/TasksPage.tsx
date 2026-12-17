import { CommitTabs } from '../components/CommitTabs';
import { TaskList } from '../components/TaskList';
import s from './tasks-page.module.css';

export function TasksPage() {
  return (
    <div className={s.page}>
      <CommitTabs />
      <h1 className={`${s.title} rise`}>Tasks without a goal</h1>
      <p className={s.lead}>
        Errands, one-offs, anything that doesn’t build towards something bigger. You can move one
        into a goal later from its menu.
      </p>
      <TaskList goalId={null} />
    </div>
  );
}
