import { createServer } from 'node:http';
import worker from '../dist/server/index.js';

const server = createServer(async (req, res) => {
  try {
    if (req.url === '/__qa/mobile') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(
        '<!doctype html><title>Mobile viewport QA</title><iframe title="Pilot at 390 pixels" src="/" style="width:390px;height:790px;border:1px solid #aaa"></iframe>',
      );
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const request = new Request('http://localhost' + req.url, {
      method: req.method,
      headers: req.headers,
      ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
    });
    const response = await worker.fetch(request, {});
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    res.writeHead(500);
    res.end('Local server error');
  }
});
const port = Number(process.env.PORT || 3000);
server.listen(port, '0.0.0.0', () => console.log('Pilot preview on port', port));
