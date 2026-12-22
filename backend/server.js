const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const groupRoutes = require('./routes/groupRoutes');
const restaurantRoutes = require('./routes/restaurantRoutes');
const comboRoutes = require('./routes/comboRoutes');
const recommendationRoutes = require('./routes/recommendationRoutes');
const swiggyRoutes = require('./routes/swiggyRoutes');

// 1. Load environment variables from backend/.env
dotenv.config();

// 2. Initialize Express application
const app = express();
const PORT = process.env.PORT || 5000;

// 3. Configure strict CORS (supports comma-separated CLIENT_URL origins in production)
const isProduction = process.env.NODE_ENV === 'production';
const configuredOrigins = String(process.env.CLIENT_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const devOrigins = isProduction
  ? []
  : ['http://localhost:5173', 'http://127.0.0.1:5173'];

const allowedOrigins = [...new Set([...devOrigins, ...configuredOrigins])];

app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser health checks / curl requests without an Origin header
      if (!origin) return callback(null, true);
      const cleanOrigin = origin.trim().replace(/\/+$/, '');
      if (allowedOrigins.includes(cleanOrigin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  })
);

// Basic security headers without leaking stack details
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// 4. Enable JSON request body parsing
app.use(express.json());

// 5. Connection manager supporting both persistent servers and serverless cold starts
let dbStatusMessage = 'Not initialized';
let dbConnectPromise = null;

async function ensureDbConnected() {
  if (mongoose.connection.readyState === 1) {
    return { connected: true };
  }
  if (!dbConnectPromise) {
    dbConnectPromise = connectDB()
      .then((result) => {
        dbStatusMessage = result.connected
          ? `Connected (${result.host})`
          : `Disconnected (${result.message})`;
        if (!result.connected) {
          dbConnectPromise = null;
        }
        return result;
      })
      .catch((err) => {
        dbConnectPromise = null;
        dbStatusMessage = 'Disconnected (Connection error)';
        return { connected: false, message: err?.message || 'Connection error' };
      });
  }
  return dbConnectPromise;
}

// Kick off initial connection eagerly
ensureDbConnected();

// Ensure MongoDB connection resolves before handling API requests on cold starts
app.use('/api', async (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    await ensureDbConnected();
  }
  next();
});

// 6. Root & Health check routes to verify backend status
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'ComboCrew Backend API',
    healthCheck: '/api/health',
  });
});

app.get('/api/health', (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;

  res.status(200).json({
    success: true,
    status: 'ok',
    service: 'ComboCrew Backend API',
    tagline: 'Different Tastes. One Smart Combo.',
    database: isDbConnected ? 'connected' : 'disconnected',
    databaseDetails: isProduction
      ? isDbConnected
        ? 'Connected'
        : 'Disconnected'
      : dbStatusMessage,
    timestamp: new Date().toISOString(),
  });
});

// 7. Mount Stage 2.3 REST API routes
app.use('/api/groups', groupRoutes);
app.use('/api/restaurants', restaurantRoutes);
app.use('/api/combos', comboRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/swiggy', swiggyRoutes);

// 8. 404 Not Found and centralized error-handling middleware
app.use(notFound);
app.use(errorHandler);

// 9. Start the HTTP server only when executed directly (allows Vercel Functions import)
if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ComboCrew backend server listening on port ${PORT}`);
  });
}

module.exports = app;
