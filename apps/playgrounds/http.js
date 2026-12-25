const express = require('express');
const path = require('path');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = Number(process.env.PORT) || 8080;

const log = (level, msg, fields = {}) =>
  console.log(JSON.stringify({ level, time: new Date().toISOString(), name: 'playgrounds', ...fields, msg }));

let draining = false;
app.get('/health/live', (_req, res) => res.json({ status: 'ok' }));
app.get('/health/ready', (_req, res) =>
  res.status(draining ? 503 : 200).json({ status: draining ? 'draining' : 'ok' }),
);

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});
app.use(limiter);

app.use('/vscode', express.static(path.join(__dirname, 'vscode/assets')));
app.use('/vscode', express.static(path.join(__dirname, 'vscode')));

app.use('/pages', express.static(path.join(__dirname, 'pages')));
app.use('/scripts', express.static(path.join(__dirname, 'scripts')));
app.use('/assets', express.static(path.join(__dirname, 'assets')));

app.get('/playground', limiter, (req, res) => {
  res.sendFile(path.join(__dirname, 'pages/playground.html'));
});

app.get('/preflight', limiter, (req, res) => {
  res.sendFile(path.join(__dirname, 'pages/preflight.html'));
});

app.get('/', (req, res) => {
  res.redirect('/preflight');
});

app.use((req, res) => {
  res.redirect('/preflight');
});

const server = app.listen(PORT, () => log('info', 'playgrounds listening', { port: PORT }));

process.on('SIGTERM', () => {
  if (draining) return;
  draining = true;
  log('info', 'shutting down');
  setTimeout(() => server.close(() => process.exit(0)), Number(process.env.SHUTDOWN_DRAIN_MS ?? 5000));
});
