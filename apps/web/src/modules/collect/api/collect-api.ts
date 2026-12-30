import type {
  CollectActivity,
  CollectAllow,
  CollectAppResponse,
  CollectApprove,
  CollectDayResponse,
  CollectFocus,
  CollectInteraction,
  CollectStart,
  CollectDiscard,
  CollectRuleInput,
  CollectRuleResponse,
  CollectSettingsBody,
} from '@lesfric/contracts';

export type Day = CollectDayResponse;
export type Draft = Day['drafts'][number];
export type Rule = CollectRuleResponse;
export type Settings = CollectSettingsBody;
export type UsedApp = CollectAppResponse;
export type { CollectInteraction as Interaction };
export type { CollectActivity as Activity, CollectAllow as Allow };
export type Live = Day['lives'][number];
export type Track = Day['tracked'][number];
export type { CollectApprove as Approval, CollectRuleInput as RuleInput };

export interface CollectApi {
  day(date: string): Promise<Day>;
  /** Recalculates entries' focus from the distraction inside them. */
  applyFocus(input: CollectFocus): Promise<void>;
  /** Keeps a stretch as an interaction only, with no time entry. */
  interaction(input: CollectInteraction): Promise<void>;
  approve(input: CollectApprove): Promise<void>;
  discard(input: CollectDiscard): Promise<void>;
  restore(id: string): Promise<void>;
  /** The task an entry that is already logged is on, or null. */
  entryTask(date: string, entryId: string): Promise<string | null>;
  /** Links such an entry to a task, or with null takes it off its task. */
  linkTask(entryId: string, taskId: string | null): Promise<void>;
  /** Says what a device is being used for, until its timer ends. */
  setActivity(input: CollectActivity): Promise<void>;
  deleteActivity(id: string): Promise<void>;
  /** Ends a device's timer, now or at an earlier moment. */
  stop(device: string, at?: string): Promise<void>;
  /** Has a running timer begin earlier than the device saw. */
  start(input: CollectStart): Promise<void>;
  /** Ends an entry that is already logged sooner. */
  cutEntry(entryId: string, end: string): Promise<void>;
  /** Which apps don't count as distraction over a stretch. */
  allow(input: CollectAllow): Promise<void>;
  rules(): Promise<Rule[]>;
  saveRule(input: CollectRuleInput): Promise<Rule>;
  deleteRule(id: string): Promise<void>;
  apps(): Promise<UsedApp[]>;
  settings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
}
