import { getDatabaseStatus } from '../config/db.js';

export const getHealthStatus = (req, res) => {
  const dbStatus = getDatabaseStatus();
  const isHealthy = dbStatus === 'connected';

  res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    status: isHealthy ? 'ok' : 'degraded',
    service: 'splitly-api',
    environment: process.env.NODE_ENV || 'development',
    database: {
      status: dbStatus,
    },
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
};
