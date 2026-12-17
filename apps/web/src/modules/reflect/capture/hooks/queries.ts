import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateFeelingRequest,
  CreateFeelingTypeRequest,
  CreateThoughtRequest,
  PatchFeelingRequest,
  PatchFeelingTypeRequest,
  PatchThoughtRequest,
} from '../api/capture-api';
import { useCaptureDeps } from './capture-context';

export function useFeelingTypes() {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'feeling-types'],
    queryFn: () => api.listFeelingTypes(),
  });
}

export function useFeelings(personId: string) {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'feelings', personId],
    queryFn: () => api.listFeelings(personId),
  });
}

export function useThoughts(personId: string) {
  const { api } = useCaptureDeps();
  return useQuery({
    queryKey: ['capture', 'thoughts', personId],
    queryFn: () => api.listThoughts(personId),
  });
}

/** Feelings feed Connect's statistics, so a write here makes everything stale. */
function useWrite<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => client.invalidateQueries() });
}

export function useSaveFeelingType() {
  const { api } = useCaptureDeps();
  return useWrite(
    (v: { id: string; patch: PatchFeelingTypeRequest } | { input: CreateFeelingTypeRequest }) =>
      'id' in v ? api.updateFeelingType(v.id, v.patch) : api.createFeelingType(v.input),
  );
}
export function useDeleteFeelingType() {
  const { api } = useCaptureDeps();
  return useWrite((id: string) => api.deleteFeelingType(id));
}

export function useSaveFeeling() {
  const { api } = useCaptureDeps();
  return useWrite(
    (v: { id: string; patch: PatchFeelingRequest } | { input: CreateFeelingRequest }) =>
      'id' in v ? api.updateFeeling(v.id, v.patch) : api.createFeeling(v.input),
  );
}
export function useDeleteFeeling() {
  const { api } = useCaptureDeps();
  return useWrite((id: string) => api.deleteFeeling(id));
}

export function useSaveThought() {
  const { api } = useCaptureDeps();
  return useWrite(
    (v: { id: string; patch: PatchThoughtRequest } | { input: CreateThoughtRequest }) =>
      'id' in v ? api.updateThought(v.id, v.patch) : api.createThought(v.input),
  );
}
export function useDeleteThought() {
  const { api } = useCaptureDeps();
  return useWrite((id: string) => api.deleteThought(id));
}
