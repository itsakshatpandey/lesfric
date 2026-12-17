import { createContext, useContext } from 'react';
import type { ChronicleApi } from '../api/chronicle-api';

export interface ChronicleDeps {
  api: ChronicleApi;
  /** The user's timezone, which decides where one day ends and the next begins. */
  timezone: string;
}

export const ChronicleContext = createContext<ChronicleDeps | null>(null);

export function useChronicleDeps(): ChronicleDeps {
  const value = useContext(ChronicleContext);
  if (!value) throw new Error('Chronicle components must be rendered inside ChronicleContext');
  return value;
}
