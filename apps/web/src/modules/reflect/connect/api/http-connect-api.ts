import type { PersonTemplate } from '@lesfric/contracts';
import type { HttpClient } from '../../../../shared/http/client';
import type { ConnectApi } from './connect-api';

const C = '/reflect/connect';
const J = '/reflect/capture';

export function createHttpConnectApi(http: HttpClient): ConnectApi {
  return {
    listPeople: () => http.get(`${C}/people`),
    getPerson: (id) => http.get(`${C}/people/${id}`),
    createPerson: (input) => http.post(`${C}/people`, input),
    updatePerson: (id, patch) => http.patch(`${C}/people/${id}`, patch),
    deletePerson: (id) => http.delete(`${C}/people/${id}`),
    getTemplate: async () => (await http.get<PersonTemplate>(`${C}/person-template`)).template,
    saveTemplate: async (template) => {
      await http.put(`${C}/person-template`, { template });
    },

    listInteractions: (from, to) => http.get(`${C}/interactions?from=${from}&to=${to}`),
    listInteractionsWith: (personId) => http.get(`${C}/interactions?personId=${personId}`),
    createInteraction: (input) => http.post(`${C}/interactions`, input),
    updateInteraction: (id, patch) => http.patch(`${C}/interactions/${id}`, patch),
    deleteInteraction: (id) => http.delete(`${C}/interactions/${id}`),
    listTrackedEntries: (from, to) => http.get(`/reflect/chronicle/entries?from=${from}&to=${to}`),

    getStats: (range) => http.get(`${C}/stats?range=${range}`),

    listFeelingTypes: () => http.get(`${J}/feeling-types`),
    createFeelingType: (input) => http.post(`${J}/feeling-types`, input),
    updateFeelingType: (id, patch) => http.patch(`${J}/feeling-types/${id}`, patch),
    deleteFeelingType: (id) => http.delete(`${J}/feeling-types/${id}`),

    listFeelings: (personId) => http.get(`${J}/feelings?personId=${personId}`),
    createFeeling: (input) => http.post(`${J}/feelings`, input),
    updateFeeling: (id, patch) => http.patch(`${J}/feelings/${id}`, patch),
    deleteFeeling: (id) => http.delete(`${J}/feelings/${id}`),

    listThoughts: (personId) => http.get(`${J}/thoughts?personId=${personId}`),
    createThought: (input) => http.post(`${J}/thoughts`, input),
    updateThought: (id, patch) => http.patch(`${J}/thoughts/${id}`, patch),
    deleteThought: (id) => http.delete(`${J}/thoughts/${id}`),
  };
}
