import type {
  CreateFeelingRequest,
  CreateFeelingTypeRequest,
  CreateThoughtRequest,
  FeelingResponse,
  FeelingTypeResponse,
  PatchFeelingRequest,
  PatchFeelingTypeRequest,
  PatchThoughtRequest,
  ThoughtResponse,
} from '@lesfric/contracts';

export type FeelingType = FeelingTypeResponse;
export type Feeling = FeelingResponse;
export type Thought = ThoughtResponse;
export type {
  CreateFeelingRequest,
  CreateFeelingTypeRequest,
  CreateThoughtRequest,
  PatchFeelingRequest,
  PatchFeelingTypeRequest,
  PatchThoughtRequest,
};

export interface CaptureApi {
  listFeelingTypes(): Promise<FeelingType[]>;
  createFeelingType(input: CreateFeelingTypeRequest): Promise<FeelingType>;
  updateFeelingType(id: string, patch: PatchFeelingTypeRequest): Promise<FeelingType>;
  deleteFeelingType(id: string): Promise<void>;

  listFeelings(personId: string): Promise<Feeling[]>;
  createFeeling(input: CreateFeelingRequest): Promise<Feeling>;
  updateFeeling(id: string, patch: PatchFeelingRequest): Promise<Feeling>;
  deleteFeeling(id: string): Promise<void>;

  listThoughts(personId: string): Promise<Thought[]>;
  createThought(input: CreateThoughtRequest): Promise<Thought>;
  updateThought(id: string, patch: PatchThoughtRequest): Promise<Thought>;
  deleteThought(id: string): Promise<void>;
}
