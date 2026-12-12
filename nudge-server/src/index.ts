// HTTP API:
//   POST   /v1/devices         { token, platform: 'ios' | 'android' }  -> 204
//   DELETE /v1/devices/:token                                          -> 204
//   GET    /healthz                                                     -> 200
// Do not log request bodies or client IPs.
import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 8080);

const server = createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') {
    res.writeHead(200).end('ok');
    return;
  }
  // TODO: route /v1/devices to the store (validate token format and platform; cap body size).
  res.writeHead(501, { 'content-type': 'text/plain' }).end('not implemented');
});

// TODO: openStore(process.env.DB_PATH) and startScheduler(store, interval)
server.listen(port, () => console.log(`nudge server listening on :${port}`));
