import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { healthRouter } from './routes/health';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

export function createApp(): express.Application {
  const app = express();
  app.use(helmet());
  const origins = config.corsOrigin
    ? config.corsOrigin.split(',').map((s) => s.trim()).filter(Boolean)
    : undefined;
  app.use(cors(origins ? { origin: origins } : undefined));
  app.use(express.json({ limit: '1mb' }));
  app.use(healthRouter);
  // Register routes from docs/SERVICE_NAME/api.yaml
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
