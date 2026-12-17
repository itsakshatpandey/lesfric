import type { HttpClient } from '../../../../shared/http/client';
import type { CaptureApi } from './capture-api';

const C = '/reflect/capture';

export function createHttpCaptureApi(http: HttpClient): CaptureApi {
  return {
    listFeelingTypes: () => http.get(`${C}/feeling-types`),
    createFeelingType: (input) => http.post(`${C}/feeling-types`, input),
    updateFeelingType: (id, patch) => http.patch(`${C}/feeling-types/${id}`, patch),
    deleteFeelingType: (id) => http.delete(`${C}/feeling-types/${id}`),

    listFeelings: (personId) => http.get(`${C}/feelings?personId=${personId}`),
    createFeeling: (input) => http.post(`${C}/feelings`, input),
    updateFeeling: (id, patch) => http.patch(`${C}/feelings/${id}`, patch),
    deleteFeeling: (id) => http.delete(`${C}/feelings/${id}`),

    listThoughts: (personId) => http.get(`${C}/thoughts?personId=${personId}`),
    createThought: (input) => http.post(`${C}/thoughts`, input),
    updateThought: (id, patch) => http.patch(`${C}/thoughts/${id}`, patch),
    deleteThought: (id) => http.delete(`${C}/thoughts/${id}`),
  };
}
