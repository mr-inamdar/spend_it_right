import { api } from './api';

export async function getDashboardOverview() {
  const { data } = await api.get('/dashboard/overview');
  return data;
}

export async function listCampaigns(params = {}) {
  const { data } = await api.get('/campaigns', { params });
  return data;
}

export async function getCampaign(id) {
  const { data } = await api.get(`/campaigns/${id}`);
  return data;
}

export async function createCampaign(payload) {
  const { data } = await api.post('/campaigns', payload);
  return data;
}

export async function updateCampaign(id, payload) {
  const { data } = await api.put(`/campaigns/${id}`, payload);
  return data;
}

export async function patchCampaign(id, payload) {
  const { data } = await api.patch(`/campaigns/${id}`, payload);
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

export async function predictInfluencerPerformance(payload) {
  const { data } = await api.post('/influencers/predict', payload);
  return data;
}

export async function getMLMetrics() {
  const { data } = await api.get('/ml/metrics');
  return data;
}

export async function runBudgetOptimizer(payload) {
  const { data } = await api.post('/optimizer/allocate', payload);
  return data;
}

export async function runBudgetOptimizationEngine(payload) {
  const { data } = await api.post('/optimizer/run', payload);
  return data;
}

export async function askAIAgent(question) {
  const { data } = await api.post('/agents/ask', { question });
  return data;
}

export async function runTrendScout(campaignId = null) {
  const { data } = await api.post('/agents/trend-scout', {
    campaign_id: campaignId || null,
  });
  return data;
}

export async function runInfluencerIntel(campaignId = null) {
  const { data } = await api.post('/agents/influencer-intel', {
    campaign_id: campaignId || null,
  });
  return data;
}

export async function runCampaignAuditor(campaignId = null) {
  const { data } = await api.post('/agents/campaign-auditor', {
    campaign_id: campaignId || null,
  });
  return data;
}

export async function runAllAgents(campaignId = null) {
  const { data } = await api.post('/agents/run-all', {
    campaign_id: campaignId || null,
  });
  return data;
}

export async function getCopilotStatus() {
  const { data } = await api.get('/copilot/status');
  return data;
}

export async function sendCopilotMessage(payload) {
  const { data } = await api.post('/copilot/chat', payload);
  return data;
}

export async function approveCopilotStrategy(payload) {
  const { data } = await api.post('/copilot/approve', payload);
  return data;
}

export async function globalSearch(q) {
  const { data } = await api.get('/search', { params: { q } });
  return data;
}
