const dotenv = require('dotenv');
const connectDB = require('./config/db');
const createApp = require('./app');

// Load environment variables from .env for local `npm start` / `npm run dev`
dotenv.config();

const app = createApp();
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  // Start the HTTP server first so `npm run dev` works even when Atlas is unreachable.
  // Database connection is attempted separately; API routes will return a clear DB error until connected.
  const server = app.listen(PORT, () => {
    console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
    console.log(`API status:  http://localhost:${PORT}/`);
    console.log(`Dashboard:   http://localhost:${PORT}/dashboard`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} already in use. Set PORT in .env or stop the other process.`);
    } else {
      console.error('Server error:', err);
    }
    process.exit(1);
  });

  const shutdown = async (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      const mongoose = require('mongoose');
      if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close();
        console.log('MongoDB connection closed. Bye!');
      }
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  try {
    await connectDB();
  } catch (error) {
    console.error('MongoDB initial connection failed:', error.message);
    console.error('The server is running, but database-backed API routes will fail until MongoDB connects.');
    console.error(
      'For Atlas/Render: verify MONGODB_URI (or MONGO_URI), DB username/password, and Atlas Network Access allows your Render service IPs (0.0.0.0/0 for quick testing).'
    );
  }
};

startServer();

module.exports = app;
