import { createContext, useContext, type ComponentType } from 'react';
import type { ChronicleApi, Entry } from '../api/chronicle-api';

/** The parts of an entry that make it an interaction with people. */
export type InteractionValue = Pick<
  Entry,
  'personIds' | 'medium' | 'initiatedBy' | 'topic' | 'reason'
>;

/** UI for people on time entries. It belongs to Connect and is injected by the app. */
export interface PeopleSlots {
  Picker: ComponentType<{
    value: string[];
    onChange: (personIds: string[]) => void;
    compact?: boolean;
  }>;
  /** Medium, topic and reason. Shown once someone is picked. */
  Details: ComponentType<{
    personIds: string[];
    value: Omit<InteractionValue, 'personIds'>;
    onChange: (value: Omit<InteractionValue, 'personIds'>) => void;
  }>;
  /** The same, for showing: who it was with, the medium, who reached out, topic and reason. */
  View: ComponentType<{
    personIds: string[];
    medium: InteractionValue['medium'];
    initiatedBy: string[];
    topic: string | null;
    reason: string | null;
  }>;
  /** Extra action on the tracker: record an interaction on the shown day. */
  TrackerAction: ComponentType<{ date: string; iconOnly?: boolean }>;
}

export interface ChronicleDeps {
  api: ChronicleApi;
  /** The user's timezone, which decides where one day ends and the next begins. */
  timezone: string;
  people: PeopleSlots;
  /** Makes a new goal, for a task picker to put its task in. Goals belong to Commit. */
  NewGoal?: ComponentType<{
    initialName: string;
    onSaved: (goalId: string) => void;
    onClose: () => void;
  }>;
  /** An extra button on the timer bar. Capture puts "add an event" here. */
  TimerAction: ComponentType;
  /** Told of every finished entry once it is saved. Collect asks what distracted from it. */
  onSaved?: (entry: { id: string; start: string; end: string }) => void;
}

export const ChronicleContext = createContext<ChronicleDeps | null>(null);

export function useChronicleDeps(): ChronicleDeps {
  const value = useContext(ChronicleContext);
  if (!value) throw new Error('Chronicle components must be rendered inside ChronicleContext');
  return value;
}
