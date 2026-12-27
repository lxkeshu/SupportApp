import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { assertRequiredEnv, env } from './config/env.js';
import { isGmailConfigured } from './services/gmail.js';
import { syncGmailInbox } from './services/ticket.js';

async function start() {
  assertRequiredEnv();
  await connectDB(env.mongodbUri);
  console.log('Connected to MongoDB');

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`Server listening on http://localhost:${env.port}`);
  });

  if (env.gmail.pollIntervalSeconds > 0 && isGmailConfigured()) {
    const intervalMs = env.gmail.pollIntervalSeconds * 1000;
    console.log(`Gmail inbound polling enabled every ${env.gmail.pollIntervalSeconds}s`);
    setInterval(() => {
      syncGmailInbox().catch((err) => {
        console.error('Gmail inbox sync failed:', err.message);
      });
    }, intervalMs);
  }
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
