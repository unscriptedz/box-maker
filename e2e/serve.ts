import { preview } from 'vite';

// Keep the production server in the test runner so cleanup is portable. Shell
// process-tree termination can leave detached Vite children on Windows.
export default async function serve() {
  if (process.env.FORMBOX_BASE_URL) return;
  const server = await preview();
  return async () => {
    await new Promise<void>((resolve, reject) => {
      server.httpServer.close((error) => error ? reject(error) : resolve());
      server.httpServer.closeAllConnections();
    });
  };
}
