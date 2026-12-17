export interface FeelingType {
  id: string;
  userId: string;
  name: string;
  /** '#rrggbb' */
  color: string;
  /** From -2 (bad) to 2 (good). */
  tone: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Feeling {
  id: string;
  userId: string;
  feelingTypeId: string;
  note: string | null;
  at: Date;
  personIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface Thought {
  id: string;
  userId: string;
  text: string;
  at: Date;
  personIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

type New<T> = Omit<T, 'createdAt' | 'updatedAt'>;
export type NewFeelingType = New<FeelingType>;
export type NewFeeling = New<Feeling>;
export type NewThought = New<Thought>;
