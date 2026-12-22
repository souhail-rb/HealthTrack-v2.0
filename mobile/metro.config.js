const http = require('http');
const { getDefaultConfig } = require('expo/metro-config');

const DJANGO = { host: '127.0.0.1', port: 8000 };

/**
 * Passes /api/ requests on to Django on this computer. The phone then only has to
 * reach Expo, so Django needs no LAN address, firewall rule or extra settings.
 */
function forwardToDjango(req, res) {
  const upstream = http.request(
    {
      ...DJANGO,
      method: req.method,
      path: req.originalUrl || req.url,
      headers: { ...req.headers, host: `${DJANGO.host}:${DJANGO.port}` },
    },
    (reply) => {
      res.writeHead(reply.statusCode, reply.headers);
      reply.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (res.headersSent) return res.destroy();
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ detail: 'Django is not running. Start it on your computer with: python manage.py runserver' }));
  });
  res.on('close', () => upstream.destroy());
  req.pipe(upstream);
}

const config = getDefaultConfig(__dirname);
const { enhanceMiddleware } = config.server;
config.server.enhanceMiddleware = (middleware, server) => {
  const next = enhanceMiddleware ? enhanceMiddleware(middleware, server) : middleware;
  return (req, res, done) => (req.url.startsWith('/api/') ? forwardToDjango(req, res) : next(req, res, done));
};

module.exports = config;
