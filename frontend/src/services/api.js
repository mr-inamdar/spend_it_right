import axios from 'axios';

const rawBaseURL = (import.meta.env.VITE_API_BASE_URL || '/api').trim();
const baseURL = rawBaseURL.replace(/\/+$/, '') || '/api';

export const api = axios.create({
  baseURL,

  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function getApiBaseUrl() {
  return baseURL;
}
