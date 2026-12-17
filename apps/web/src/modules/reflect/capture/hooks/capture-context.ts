import { createContext, useContext, type ComponentType } from 'react';
import type { CaptureApi } from '../api/capture-api';

export interface CaptureDeps {
  api: CaptureApi;
  /** The user's timezone, which decides where one day ends and the next begins. */
  timezone: string;
  /** Chooses who a thought or feeling is about. People belong to Connect. */
  PeoplePicker: ComponentType<{
    label: string;
    value: string[];
    onChange: (ids: string[]) => void;
  }>;
}

export const CaptureContext = createContext<CaptureDeps | null>(null);

export function useCaptureDeps(): CaptureDeps {
  const value = useContext(CaptureContext);
  if (!value) throw new Error('Capture components must be rendered inside CaptureContext');
  return value;
}
