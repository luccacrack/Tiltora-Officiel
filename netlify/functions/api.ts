import express from 'express';
import serverless from 'serverless-http';
import { createApiApp, normalizeNetlifyApiUrl } from '../../src/server/app.ts';

const netlifyApp = express();

netlifyApp.use((req, _res, next) => {
  req.url = normalizeNetlifyApiUrl(req.url || '/');
  next();
});

netlifyApp.use(createApiApp());

const serverlessHandler = serverless(netlifyApp);

export const handler = async (
  event: Record<string, unknown>,
  context: { callbackWaitsForEmptyEventLoop?: boolean },
) => {
  context.callbackWaitsForEmptyEventLoop = false;
  return serverlessHandler(event, context);
};
