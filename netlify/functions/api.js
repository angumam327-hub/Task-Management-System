const serverless = require('serverless-http');
const createApp = require('../../app');

// Create once per warm Lambda container so the Express app and DB connection are reused.
const app = createApp();

const handler = serverless(app);

exports.handler = async (event, context) => {
  // Do not wait for empty event loop; keeps serverless responses fast.
  context.callbackWaitsForEmptyEventLoop = false;
  return handler(event, context);
};
