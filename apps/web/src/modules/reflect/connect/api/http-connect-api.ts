import type { PersonTemplate } from '@lesfric/contracts';
import type { HttpClient } from '../../../../shared/http/client';
import type { ConnectApi } from './connect-api';

const C = '/reflect/connect';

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

    listMediums: () => http.get(`${C}/mediums`),
    createMedium: (name) => http.post(`${C}/mediums`, { name }),
    renameMedium: (id, name) => http.patch(`${C}/mediums/${id}`, { name }),

    getStats: (range, offset) => http.get(`${C}/stats?range=${range}&offset=${String(offset)}`),
  };
}
