const dotenv = require('dotenv');
const connectDB = require('./config/db');
const createApp = require('./app');

// Load environment variables from .env for local `npm start` / `npm run dev`
dotenv.config();

const app = createApp();
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    const server = app.listen(PORT, () => {
      console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
      console.log(`API status:  http://localhost:${PORT}/`);
      console.log(`Dashboard:   http://localhost:${PORT}/dashboard`);
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} already in use. Set PORT in .env.`);
      } else {
        console.error('Server error:', err);
      }
      process.exit(1);
    });

    const shutdown = async (signal) => {
      console.log(`\n${signal} received. Shutting down gracefully...`);
      server.close(async () => {
        const mongoose = require('mongoose');
        await mongoose.connection.close();
        console.log('MongoDB connection closed. Bye!');
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();

module.exports = app;
