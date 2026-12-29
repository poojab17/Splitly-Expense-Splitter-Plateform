import { apiRequest } from './api.js';

export const parseExpenseWithAI = ({ input, groupId, clarificationAnswer } = {}) =>
  apiRequest('/ai/parse-expense', {
    method: 'POST',
    body: {
      input,
      ...(groupId && groupId !== 'auto' ? { groupId } : {}),
      ...(clarificationAnswer ? { clarificationAnswer } : {}),
    },
  });
