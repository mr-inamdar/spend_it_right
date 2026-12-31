import { api } from './api';

export async function getDashboardOverview() {
  const { data } = await api.get('/dashboard/overview');
  return data;
}

export async function listCampaigns(params = {}) {
  const { data } = await api.get('/campaigns', { params });
  return data;
}

export async function createCampaign(payload) {
  const { data } = await api.post('/campaigns', payload);
  return data;
}

export async function updateCampaignStatus(id, status) {
  const { data } = await api.patch(`/campaigns/${id}`, { status });
  return data;
}

export async function deleteCampaign(id) {
  const { data } = await api.delete(`/campaigns/${id}`);
  return data;
}

export async function listInfluencers(params = {}) {
  const { data } = await api.get('/influencers', { params });
  return data;
}

export async function analyzeInfluencer(id) {
  const { data } = await api.post(`/influencers/${id}/analyze`);
  return data;
}

export async function runBudgetOptimizer(payload) {
  const { data } = await api.post('/optimizer/allocate', payload);
  return data;
}

export async function askAIAgent(question) {
  const { data } = await api.post('/agents/ask', { question });
  return data;
}

export async function globalSearch(q) {
  const { data } = await api.get('/search', { params: { q } });
  return data;
}
