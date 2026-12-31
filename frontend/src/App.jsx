import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import CreateCampaignModal from './components/CreateCampaignModal';
import { useHealthStatus } from './hooks/useHealthStatus';
import AppShell from './layouts/AppShell';
import AIAgentsPage from './pages/AIAgentsPage';
import BudgetOptimizerPage from './pages/BudgetOptimizerPage';
import CampaignsPage from './pages/CampaignsPage';
import InfluencersPage from './pages/InfluencersPage';
import OverviewPage from './pages/OverviewPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import { getDashboardOverview } from './services/dashboardService';

export default function App() {
  const healthState = useHealthStatus({ pollIntervalMs: 15000 });
  const [workspace, setWorkspace] = useState('Apex Studio · Q4');
  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadOverview = useCallback(async () => {
    try {
      const data = await getDashboardOverview();
      setOverview(data);
      setOverviewError(null);
    } catch (err) {
      setOverviewError(
        err.response?.data?.detail ||
          err.message ||
          'Unable to load dashboard overview from FastAPI.'
      );
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, refreshKey]);

  const handleDataChanged = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  return (
    <>
      <AppShell
        status={healthState.status}
        workspace={workspace}
        onChangeWorkspace={setWorkspace}
        notifications={overview?.notifications || []}
        onNewCampaign={() => setCreateOpen(true)}
      >
        <Routes>
          <Route
            path="/"
            element={
              <OverviewPage
                overview={overview}
                loading={overviewLoading}
                error={overviewError}
                onNewCampaign={() => setCreateOpen(true)}
              />
            }
          />
          <Route
            path="/campaigns"
            element={
              <CampaignsPage
                refreshKey={refreshKey}
                onNewCampaign={() => setCreateOpen(true)}
                onChanged={handleDataChanged}
              />
            }
          />
          <Route
            path="/influencers"
            element={<InfluencersPage onChanged={handleDataChanged} />}
          />
          <Route
            path="/ai-agents"
            element={<AIAgentsPage insights={overview?.insights || []} />}
          />
          <Route path="/budget-optimizer" element={<BudgetOptimizerPage />} />
          <Route path="/reports" element={<ReportsPage overview={overview} />} />
          <Route
            path="/settings"
            element={
              <SettingsPage workspace={workspace} healthState={healthState} />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>

      <CreateCampaignModal
        open={createOpen}
        workspace={workspace}
        onClose={() => setCreateOpen(false)}
        onCreated={handleDataChanged}
      />
    </>
  );
}
