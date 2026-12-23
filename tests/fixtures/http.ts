// A web server on this computer for tests of scripts that make requests.
import { once } from 'node:events';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'node:test';

/** Starts the server on a free port, stops it after the test, and returns the port. */
export async function listen(t: TestContext, server: Server): Promise<number> {
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return (server.address() as AddressInfo).port;
}

export const listenHttp = (t: TestContext, listener: RequestListener): Promise<number> =>
  listen(t, createServer(listener));
