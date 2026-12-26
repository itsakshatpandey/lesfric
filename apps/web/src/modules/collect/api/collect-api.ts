import type {
  CollectAppResponse,
  CollectApprove,
  CollectDayResponse,
  CollectFocus,
  CollectInteraction,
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
  rules(): Promise<Rule[]>;
  saveRule(input: CollectRuleInput): Promise<Rule>;
  deleteRule(id: string): Promise<void>;
  apps(): Promise<UsedApp[]>;
  settings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
}
