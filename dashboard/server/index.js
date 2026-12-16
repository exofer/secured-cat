const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const { authMiddleware, getSessionFromRequest } = require('./auth');
const { get, isOwner, getConfig } = require('./db');
const { startChainWatcher } = require('./services/checkoutService');
const { requestLogger } = require('./middleware/requestLogger');
const { logError } = require('./utils/logger');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

// Middleware
app.set('trust proxy', true);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use('/api/v1', cors());
app.use((req, res, next) => {
  if (req.path.startsWith('/api/v1')) return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  const cfg = getConfig();
  const allowed = new Set([
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`,
    ...(cfg?.vpsip ? [`http://${cfg.vpsip}:${PORT}`, `https://${cfg.vpsip}`] : []),
    ...(Array.isArray(cfg?.domains) ? cfg.domains.filter(Boolean).flatMap(d => [`https://${d}`, `http://${d}`]) : [])
  ]);
  if (allowed.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
app.use(cookieParser());
app.use(requestLogger);

// Health check
app.get('/health', (req, res) => {
  res.json({ ok: true, service: 'nova-dashboard', uptime: Math.round(process.uptime()) });
});

// Serve static assets from public/
const publicDir = path.join(__dirname, '../public');
app.use(express.static(publicDir));

app.get('/landing', (req, res) => {
  res.sendFile(path.join(publicDir, 'landing.html'));
});

app.get(/^\/dashboard(?:\/.*)?$/, (req, res) => {
  const session = getSessionFromRequest(req);
  if (!session) {
    return res.redirect('/landing?login=1');
  }
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.get('/api-docs', (req, res) => {
  res.sendFile(path.join(publicDir, 'api-docs.html'));
});

// Standalone public share page (completely separate from dashboard shell)
app.get('/share/:token', (req, res) => {
  res.sendFile(path.join(publicDir, 'share.html'));
});

// Authentication, registration, sessions & Discord account linking
app.use('/api/auth', require('./routes/auth'));

// Public passcode-protected share endpoints (accessible without dashboard login)
app.use('/api/share', require('./routes/share'));

// Paid Public API v1 (authenticated via Bearer sc_live_... API key)
app.use('/api/v1', require('./routes/v1'));

// Apply auth middleware to all other /api routes
app.use('/api', authMiddleware);

// Mount API routes
app.use('/api/apikeys', require('./routes/apikeys'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/accounts', require('./routes/accounts'));
app.use('/api/secure', require('./routes/secure'));
app.use('/api/emails', require('./routes/emails'));
app.use('/api/tools', require('./routes/tools'));
app.use('/api/bots', require('./routes/bots'));
app.use('/api/builder', require('./routes/builder'));
app.use('/api/proxies', require('./routes/proxies'));
app.use('/api/license', require('./routes/license'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/events', require('./routes/events'));

// Public redirect to configured secured.cat Discord server
app.get('/discord', (req, res) => {
  const cfg = getConfig() || {};
  const discordUrl = (cfg.discordServer && cfg.discordServer !== 'https://discord.gg/')
    ? cfg.discordServer
    : (cfg.shoplink || cfg.discordServer || 'https://discord.gg/');
  res.redirect(discordUrl);
});

// Fallback to SPA index.html
app.use((req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

// Global error logger
app.use((err, req, res, _next) => {
  logError('express', err, { requestId: req.requestId, path: req.originalUrl, method: req.method });
  if (!res.headersSent) {
    res.status(500).json({ success: false, error: err?.message || 'Internal server error', requestId: req.requestId });
  }
});

let activeServer = null;

function startDashboardServer() {
  if (activeServer) return activeServer;
  startChainWatcher();
  const server = app.listen(PORT, HOST, () => {
    const cfg = getConfig();
    const publicIp = cfg?.vpsip || HOST;
    console.log(`\n======================================================`);
    console.log(`🚀 secured.cat Dashboard & Public API Running!`);
    console.log(`📡 Local:   http://localhost:${PORT}`);
    console.log(`📡 Network: http://${publicIp}:${PORT}`);
    console.log(`⚡ Environment: Node.js ${process.version}`);
    console.log(`======================================================\n`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`[DASHBOARD] Port ${PORT} already in use; skipping duplicate listener.`);
    } else {
      console.error('[DASHBOARD] Server error:', err.message);
    }
  });

  activeServer = server;
  return server;
}

if (require.main === module) {
  const server = startDashboardServer();
  process.on('SIGINT', () => {
    server.close(() => process.exit(0));
  });
}

app.startDashboardServer = startDashboardServer;
module.exports = app;
