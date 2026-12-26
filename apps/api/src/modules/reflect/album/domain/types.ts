export interface Photo {
  id: string;
  userId: string;
  kind: 'day' | 'person' | 'interaction' | 'goal' | 'event';
  /** A date for a day, otherwise the id of the thing. */
  targetId: string;
  /** The day a person's or a goal's picture is for. Null for kinds that take it from the thing. */
  date: string | null;
  mimeType: string;
  size: number;
  createdAt: Date;
}

export type PhotoTarget = Pick<Photo, 'kind' | 'targetId'>;
