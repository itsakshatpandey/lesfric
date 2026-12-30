import { createContext, useContext, type ComponentType } from 'react';
import type { CaptureApi } from '../api/capture-api';

/** A Chronicle category, as Capture shows it. */
export interface CategoryOption {
  id: string;
  name: string;
  /** '#rrggbb' */
  color: string;
  archived: boolean;
}

/** A Commit goal, as Capture shows it. */
export interface GoalOption {
  id: string;
  name: string;
  parentGoalId?: string | null;
}

export interface CaptureDeps {
  /** Shown after a difficult feeling is logged. */
  Nudge?: ComponentType<{ feelingTypeId: string; exceptId: string; onClose: () => void }>;
  api: CaptureApi;
  /** A week's feelings drawn day by day, from the week review. `week` is its Monday. */
  FeelingGraph: ComponentType<{ week: string }>;
  /** The user's timezone, which decides where one day ends and the next begins. */
  timezone: string;
  /** Categories belong to Chronicle and goals to Commit; the app says how to load them. */
  categories: () => Promise<CategoryOption[]>;
  goals: () => Promise<GoalOption[]>;
  /** Makes a task with no goal and returns its id. Tasks belong to Commit. */
  createTask: (name: string) => Promise<string>;
  /** Chooses who a thought or feeling is about. People belong to Connect. */
  PeoplePicker: ComponentType<{
    label: string;
    value: string[];
    onChange: (ids: string[]) => void;
  }>;
  /** Who or what a record is about, for showing rather than choosing. Both belong to Connect. */
  PersonNames: ComponentType<{ ids: string[] }>;
  InteractionNames: ComponentType<{ ids: string[] }>;
  /** Chooses which interactions it is about. Narrowed to those with `personIds`, if any. */
  InteractionPicker: ComponentType<{
    personIds: string[];
    value: string[];
    /** `people` are those of an interaction just chosen. */
    onChange: (ids: string[], people: string[]) => void;
  }>;
}

export const CaptureContext = createContext<CaptureDeps | null>(null);

export function useCaptureDeps(): CaptureDeps {
  const value = useContext(CaptureContext);
  if (!value) throw new Error('Capture components must be rendered inside CaptureContext');
  return value;
}
