import type {
  AimRequestSchema,
  Decision,
  DecisionRequest,
  GoalPace,
  PlanRequest,
  WeekReview,
} from '@lesfric/contracts';
import type { z } from 'zod';
import { NotFoundError } from '../../../../shared/errors/app-error.js';
import type { RequestContext } from '../../../../shared/http/request-context.js';
import type { IdGenerator } from '../../../../shared/ids/id-generator.js';
import type { Clock } from '../../../../shared/time/clock.js';
import {
  addDays,
  dayOfWeek,
  startOfDayInZone,
  todayIn,
  toDateStringInZone,
} from '../../../../shared/time/dates.js';
import { chains, median, minutesIn, type Minutes, type Span } from '../domain/pace.js';
import type { StoredAim } from '../domain/types.js';
import type { ReviewChronicle, ReviewCommit } from '../ports.js';
import type { ReviewRepository } from '../repositories/review.repository.js';

/** How many earlier weeks a typical week is worked out from. */
const HISTORY = 4;
/** With fewer weeks than this behind it, there is no "usual" yet. */
const MIN_WEEKS = 2;
const WEEK_MS = 7 * 86_400_000;

export const mondayOf = (date: string) => addDays(date, 1 - dayOfWeek(date));

export class ReviewService {
  constructor(
    private readonly repo: ReviewRepository,
    private readonly commit: ReviewCommit,
    private readonly chronicle: ReviewChronicle,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async week(ctx: RequestContext, date: string): Promise<WeekReview> {
    const week = mondayOf(date);
    const start = (monday: string) => startOfDayInZone(monday, ctx.timezone).getTime();
    const [goals, aims, decisions] = await Promise.all([
      this.commit.outline(ctx.userId),
      this.repo.aimsUpTo(ctx.userId, week),
      this.repo.decisions(ctx.userId, 20),
    ]);
    const now = this.clock.now().getTime();
    const oldest = decisions.reduce((a, d) => (d.date < a ? d.date : a), week);
    const from = start(addDays(mondayOf(oldest), -7 * HISTORY));
    const to = start(addDays(week, 7));
    const entries = await this.chronicle.listEntries(ctx, {
      from: new Date(from),
      to: new Date(to),
    });
    const spans: Span[] = entries.map((e) => ({
      start: e.start.getTime(),
      end: e.end?.getTime() ?? now,
      taskIds: e.taskIds,
      taskWeights: e.taskWeights,
    }));
    const taskGoals = chains(goals);
    const weekOf = (monday: string, upTo = WEEK_MS): Minutes =>
      minutesIn(spans, taskGoals, start(monday), start(monday) + upTo);

    /** How far into the week it is now: all of it for a week gone by. */
    const elapsed = Math.min(WEEK_MS, Math.max(0, now - start(week)));
    const earlier = Array.from({ length: HISTORY }, (_, i) => addDays(week, -7 * (i + 1))).map(
      (monday) => ({ monday, full: weekOf(monday), byNow: weekOf(monday, elapsed) }),
    );
    // A week with nothing tracked at all is a week the app wasn't used, not a lazy one.
    const known = earlier.filter((w) => w.full.total > 0);
    const usual = (of: (w: (typeof known)[number]) => number) =>
      known.length < MIN_WEEKS ? null : Math.round(median(known.map(of)));
    const current = weekOf(week);

    const pace: GoalPace[] = goals.map((goal) => {
      const own = aims.filter((a) => a.goalId === goal.id);
      return {
        goalId: goal.id,
        name: goal.name,
        parentGoalId: goal.parentGoalId,
        status: goal.status,
        minutes: Math.round(current.byGoal.get(goal.id) ?? 0),
        usualMinutes: usual((w) => w.full.byGoal.get(goal.id) ?? 0),
        usualByNowMinutes: usual((w) => w.byNow.byGoal.get(goal.id) ?? 0),
        aim: aimFor(own, week),
        shortWeeks: shortRun(own, week, (monday) => weekOf(monday).byGoal.get(goal.id) ?? 0),
      };
    });

    return {
      week,
      goals: pace,
      totalMinutes: Math.round(current.total),
      usualMinutes: usual((w) => w.full.onGoals),
      decisions: decisions.map((d) => {
        const decided = mondayOf(d.date);
        const weekly = (mondays: string[]) => {
          const found = mondays
            .map((m) => weekOf(m))
            .filter((w) => w.total > 0)
            .map((w) => (d.goalId ? (w.byGoal.get(d.goalId) ?? 0) : 0));
          return d.goalId && found.length ? Math.round(median(found)) : null;
        };
        const since: string[] = [];
        // Only whole weeks after the one it was made in: a part week would look like a drop.
        for (let m = addDays(decided, 7); m <= week && start(m) + WEEK_MS <= now;) {
          since.push(m);
          m = addDays(m, 7);
        }
        return {
          ...d,
          beforeMinutes: weekly(
            Array.from({ length: HISTORY }, (_, i) => addDays(decided, -7 * (i + 1))),
          ),
          sinceMinutes: weekly(since),
        } satisfies Decision;
      }),
    };
  }

  async setAim(
    ctx: RequestContext,
    goalId: string,
    date: string,
    aim: z.output<typeof AimRequestSchema>,
  ) {
    await this.commit.assertGoalsExist(ctx.userId, [goalId]);
    await this.repo.saveAim(ctx.userId, this.ids.next(), {
      goalId,
      week: mondayOf(date),
      ...aim,
    });
  }

  plans(ctx: RequestContext) {
    return this.repo.plans(ctx.userId);
  }

  addPlan(ctx: RequestContext, plan: PlanRequest) {
    return this.repo.addPlan(ctx.userId, this.ids.next(), plan);
  }

  async updatePlan(ctx: RequestContext, id: string, plan: PlanRequest) {
    const saved = await this.repo.updatePlan(ctx.userId, id, plan);
    if (!saved) throw new NotFoundError('Plan', id);
    return saved;
  }

  async deletePlan(ctx: RequestContext, id: string) {
    if (!(await this.repo.deletePlan(ctx.userId, id))) throw new NotFoundError('Plan', id);
  }

  async decide(ctx: RequestContext, decision: DecisionRequest) {
    if (decision.goalId) await this.commit.assertGoalsExist(ctx.userId, [decision.goalId]);
    const made = {
      ...decision,
      id: this.ids.next(),
      date: todayIn(ctx.timezone, this.clock),
      verdict: null,
    };
    await this.repo.addDecision(ctx.userId, made);
    return made;
  }

  async verdict(ctx: RequestContext, id: string, verdict: 'keep' | 'undo') {
    if (!(await this.repo.setVerdict(ctx.userId, id, verdict))) {
      throw new NotFoundError('Decision', id);
    }
  }

  async deleteDecision(ctx: RequestContext, id: string) {
    if (!(await this.repo.deleteDecision(ctx.userId, id))) throw new NotFoundError('Decision', id);
  }

  /** The local date now, for callers that have none. */
  today(ctx: RequestContext) {
    return toDateStringInZone(this.clock.now(), ctx.timezone);
  }
}

/** The latest aim at or before the week. A mark belongs to the week it was given in. */
function aimFor(aims: readonly StoredAim[], week: string) {
  const last = aims.at(-1);
  if (!last || (last.text === null && last.hours === null)) return null;
  const carried = last.week !== week;
  return { text: last.text, hours: last.hours, mark: carried ? null : last.mark, carried };
}

/** Weeks in a row before `week` whose aimed hours weren't reached. */
function shortRun(
  aims: readonly StoredAim[],
  week: string,
  minutes: (monday: string) => number,
): number {
  let run = 0;
  for (let monday = addDays(week, -7); run < HISTORY; monday = addDays(monday, -7)) {
    const aim = aims.filter((a) => a.week <= monday).at(-1);
    if (!aim?.hours || minutes(monday) >= aim.hours * 60) break;
    run += 1;
  }
  return run;
}
