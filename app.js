const path = require('path');
const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const morgan = require('morgan');

// Load .env when running locally; hosting platforms inject env vars in production.
dotenv.config();

const connectDB = require('./config/db');
const taskRoutes = require('./routes/taskRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

/**
 * Creates the Express app (no listen). Used by:
 * - server.js for local npm start
 * - netlify/functions/api.js for serverless deployments
 */
const createApp = () => {
  const app = express();

  const configuredOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: configuredOrigins.length > 0 ? configuredOrigins : true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Accept'],
    })
  );
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  // Static assets (CSS/JS). index:false keeps "/" as JSON API status locally.
  app.use(express.static(path.join(__dirname, 'public'), { index: false }));

  // Root JSON server status endpoint (preserved)
  app.get('/', (req, res) => {
    res.status(200).json({
      success: true,
      message: 'Task Management System API is running',
      name: 'Task Management System',
      version: '1.0.0',
      endpoints: {
        dashboard: '/dashboard',
        health: '/api/health',
        tasks: '/api/tasks',
        stats: '/api/tasks/stats',
      },
    });
  });

  // Health endpoint should always respond, even when DB is down.
  app.get('/api/health', (req, res) => {
    const mongoose = require('mongoose');
    const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
    res.status(200).json({
      success: true,
      status: 'ok',
      uptime: process.uptime(),
      database: states[mongoose.connection.readyState] || 'unknown',
      timestamp: new Date().toISOString(),
    });
  });

  // Ensure MongoDB is connected for database-backed API requests.
  // Mounted only under /api so dashboard/static routes still work when DB is unavailable.
  app.use('/api', async (req, res, next) => {
    // Health was already handled above.
    if (req.path === '/health') return next();
    try {
      await connectDB();
      next();
    } catch (error) {
      next(error);
    }
  });

  app.use('/api/tasks', taskRoutes);

  app.get('/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  app.use(notFound);
  app.use(errorHandler);

  return app;
};

module.exports = createApp;
