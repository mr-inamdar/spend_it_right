import { api } from './api';

export async function fetchHealthStatus() {
  const start = performance.now();
  const response = await api.get('/health');
  const roundTripMs = Math.round((performance.now() - start) * 100) / 100;

  return {
    data: response.data,
    httpStatus: response.status,
    roundTripMs,
    checkedAt: new Date().toISOString(),
  };
}
