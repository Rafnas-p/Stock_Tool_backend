export function notFound(req, res) {
  res.status(404).json({ error: `Not found: ${req.originalUrl}` });
}

export function errorHandler(err, _req, res, _next) {
  const status = err.status || err.statusCode || 500;
  console.error(`[Error] ${status}:`, err.message);
  res.status(status).json({ error: err.message || 'Internal server error' });
}
