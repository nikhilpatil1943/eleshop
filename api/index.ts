import type { Express } from 'express';
import { createBackendApp } from '../backend/src/app.js';

/**
 * Vercel Serverless API entry point.
 * Reuses a cached Express app promise across warm invocations so MongoDB connections
 * and business configuration stay initialized without cold-rebuilding middleware.
 */
let appPromise: Promise<Express> | null = null;

function getApp(): Promise<Express> {
  if (!appPromise) {
    appPromise = createBackendApp();
  }
  return appPromise;
}

export default async function handler(req: unknown, res: unknown) {
  const app = await getApp();
  return (app as unknown as (r: unknown, s: unknown) => unknown)(req, res);
}
