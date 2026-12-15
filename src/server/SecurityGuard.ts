import express from 'express';
import path from 'node:path';
import fs from 'node:fs';

let localSessionToken = '';

export function getOrCreateLocalToken(): string {
  if (!localSessionToken) {
    localSessionToken = `slate-local-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`;
  }
  return localSessionToken;
}

export function isAllowedOrigin(origin: string, host?: string): boolean {
  if (!origin) return true; // non-browser or same-origin direct curl/fetch
  if (/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(origin)) return true;
  try {
    const parsed = new URL(origin);
    if (host && parsed.host === host) return true;
    if (/\.run\.app$/i.test(parsed.hostname)) return true;
  } catch {
    return false;
  }
  return false;
}

// Rate limiting map for API invocations
const invocationCounts = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(clientId: string, maxPerMinute = 120): boolean {
  const now = Date.now();
  let record = invocationCounts.get(clientId);
  if (!record || now > record.resetAt) {
    record = { count: 1, resetAt: now + 60_000 };
    invocationCounts.set(clientId, record);
    return true;
  }
  record.count += 1;
  if (record.count > maxPerMinute) return false;
  return true;
}

export function slateSecurityMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const origin = req.headers.origin || '';
  const host = req.headers.host;
  if (!isAllowedOrigin(origin, host)) {
    res.status(403).json({ ok: false, error: 'Forbidden origin validation failed.' });
    return;
  }

  const tokenHeader = req.headers['x-slate-local-token'];
  const consumerHeader = req.headers['x-slate-consumer'] || req.body?.caller;
  const currentLocalToken = getOrCreateLocalToken();

  // For write/modify endpoints or explicit consumer invocations, require token and origin
  const isStateMutation = ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method);
  if (isStateMutation && req.originalUrl.includes('/api/slate/')) {
    if (!tokenHeader || tokenHeader !== currentLocalToken) {
      res.status(401).json({
        ok: false,
        error: 'Unauthorized: Missing or invalid X-Slate-Local-Token header.',
        code: 'SLATE_UNAUTHORIZED_TOKEN',
      });
      return;
    }
    if (!consumerHeader) {
      res.status(400).json({
        ok: false,
        error: 'Bad Request: Missing X-Slate-Consumer header or caller identity.',
        code: 'SLATE_MISSING_CONSUMER',
      });
      return;
    }
  }

  const clientId = String(req.ip || req.headers['x-forwarded-for'] || 'local-client');
  if (!checkRateLimit(clientId)) {
    res.status(429).json({
      ok: false,
      error: 'Rate limit exceeded for Slate API invocations.',
      code: 'SLATE_RATE_LIMIT_EXCEEDED',
    });
    return;
  }

  next();
}
