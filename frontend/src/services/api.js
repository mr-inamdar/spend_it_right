import axios from 'axios';

const rawBaseURL = (import.meta.env.VITE_API_BASE_URL || '/api').trim();
const baseURL = rawBaseURL.replace(/\/+$/, '') || '/api';

export const api = axios.create({
  baseURL,
  // 30s timeout accommodates cold starts on free-tier hosts such as Render
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function getApiBaseUrl() {
  return baseURL;
}
