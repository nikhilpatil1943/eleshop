import { createBackendApp } from './app.js';
import { env } from './config/env.js';

async function startStandaloneBackend() {
  const app = await createBackendApp();
  const port = env.backendPort;
  app.listen(port, '0.0.0.0', () => {
    console.log(`[Sarwadnya Backend] REST API listening on http://localhost:${port}/api/v1`);
    console.log(`[Sarwadnya Backend] Active business config: ${env.businessConfigId}`);
  });
}

startStandaloneBackend().catch((err) => {
  console.error('[Sarwadnya Backend] Failed to start:', err);
  process.exit(1);
});
