const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const env = require('./config/env');
const ApiError = require('./utils/ApiError');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const limiterResponse = (message) => (req, res) =>
  res.status(429).json({ success: false, message, code: 'RATE_LIMITED' });

function createApp() {
  const app = express();

  if (env.trustProxy) app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = env.clientUrl
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  // Capacitor serves the packaged app from these origins.
  const mobileOrigins = [
    'capacitor://localhost',
    'ionic://localhost',
    'http://localhost',
    'https://localhost',
  ];
  const originAllowList = [...allowedOrigins, ...mobileOrigins];

  app.use(
    cors({
      origin(origin, callback) {
        // Same-origin requests (Vite proxy, curl, server-side) have no origin.
        if (!origin || originAllowList.includes('*') || originAllowList.includes(origin)) {
          return callback(null, true);
        }
        return callback(new ApiError(403, `Origin ${origin} is not allowed by CORS`, 'FORBIDDEN'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req, res) =>
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'seatsync-api',
        store: env.dataStore,
        uptimeSeconds: Math.round(process.uptime()),
        time: new Date().toISOString(),
      },
    })
  );

  const globalLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: env.isTest ? 10000 : 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: limiterResponse('Too many requests, please slow down'),
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.isTest ? 10000 : 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: limiterResponse('Too many authentication attempts, try again in 15 minutes'),
  });

  const bookingLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: env.isTest ? 10000 : 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: limiterResponse('Too many booking attempts, try again shortly'),
  });

  app.use('/api', globalLimiter);
  app.use(['/api/auth/login', '/api/auth/register'], authLimiter);
  app.use('/api/bookings', (req, res, next) =>
    req.method === 'POST' ? bookingLimiter(req, res, next) : next()
  );

  app.use('/api', routes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
