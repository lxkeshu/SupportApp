const adminClients = new Set();

/**
 * Subscribe an Express response to real-time admin SSE notifications.
 */
export function subscribeAdminStream(req, res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write('event: connected\ndata: {"ok":true}\n\n');
  adminClients.add(res);

  const keepAlive = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    adminClients.delete(res);
  });
}

/**
 * Broadcast an agent status/presence change to all connected admin dashboards.
 */
export function notifyAdminAgentsChanged(reason = 'status_changed') {
  if (adminClients.size === 0) return;
  const payload = JSON.stringify({ reason, at: Date.now() });
  for (const res of adminClients) {
    res.write(`event: agents_updated\ndata: ${payload}\n\n`);
  }
}
