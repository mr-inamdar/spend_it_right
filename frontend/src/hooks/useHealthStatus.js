import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchHealthStatus } from '../services/healthService';

const MAX_HISTORY = 12;

export function useHealthStatus({ pollIntervalMs = 15000 } = {}) {
  const [health, setHealth] = useState(null);
  const [httpStatus, setHttpStatus] = useState(null);
  const [roundTripMs, setRoundTripMs] = useState(null);
  const [lastChecked, setLastChecked] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [history, setHistory] = useState([]);
  const isMounted = useRef(true);

  const checkHealth = useCallback(async (isInitial = false) => {
    if (isInitial) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }

    try {
      const result = await fetchHealthStatus();
      if (!isMounted.current) return;

      setHealth(result.data);
      setHttpStatus(result.httpStatus);
      setRoundTripMs(result.roundTripMs);
      setLastChecked(result.checkedAt);
      setError(null);

      const timeLabel = new Date(result.checkedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      setHistory((prev) => [
        ...prev.slice(-(MAX_HISTORY - 1)),
        {
          time: timeLabel,
          apiMs: result.roundTripMs,
          dbMs: result.data?.database?.latency_ms ?? 0,
        },
      ]);
    } catch (err) {
      if (!isMounted.current) return;
      const message =
        err.response?.data?.detail ||
        err.message ||
        'Unable to reach backend API. Ensure FastAPI is running on port 8000.';
      setError(message);
      setHttpStatus(err.response?.status ?? null);
      setLastChecked(new Date().toISOString());
    } finally {
      if (isMounted.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    isMounted.current = true;
    checkHealth(true);
    return () => {
      isMounted.current = false;
    };
  }, [checkHealth]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = window.setInterval(() => {
      checkHealth(false);
    }, pollIntervalMs);
    return () => window.clearInterval(timer);
  }, [autoRefresh, pollIntervalMs, checkHealth]);

  const status = error
    ? 'offline'
    : health?.status === 'healthy'
      ? 'healthy'
      : health
        ? 'degraded'
        : 'checking';

  return {
    health,
    status,
    httpStatus,
    roundTripMs,
    lastChecked,
    error,
    loading,
    refreshing,
    autoRefresh,
    setAutoRefresh,
    history,
    refresh: () => checkHealth(false),
  };
}
