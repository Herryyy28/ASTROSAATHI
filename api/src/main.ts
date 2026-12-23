import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { FirebaseService } from './auth/firebase.service';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  process.on('unhandledRejection', (reason: any) => {
    logger.error(`Unhandled Promise Rejection: ${reason?.message || reason}`, reason?.stack);
  });
  process.on('uncaughtException', (err: Error) => {
    logger.error(`Uncaught Exception: ${err.message}`, err.stack);
  });

  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.useGlobalFilters(new AllExceptionsFilter());

  const corsOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const isProd = process.env.NODE_ENV === 'production';
  const allowLocalhostInProd = process.env.ALLOW_LOCALHOST_CORS === 'true';

  // Trust first proxy hop (Render / load balancer) so rate-limiting sees real client IP
  const server = app.getHttpAdapter().getInstance();
  if (server && typeof server.set === 'function') {
    server.set('trust proxy', 1);
  }

  // Standard HTTP security headers (HSTS, X-Content-Type-Options, X-Frame-Options, etc.)
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Allow non-browser clients (mobile apps, server-to-server)
      if (!origin) return callback(null, true);
      if (corsOrigins.includes(origin)) return callback(null, true);
      // Allow official AstroSaathi Admin Web Hosting origins
      if (
        origin === 'https://astrosaathi-5eeba.web.app' ||
        origin === 'https://astrosaathi-5eeba.firebaseapp.com'
      ) {
        return callback(null, true);
      }
      // Allow localhost origins only in non-prod (or explicit override)
      if (
        (!isProd || allowLocalhostInProd) &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked origin: ${origin}`), false);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  });

  // Root-level health check (minimal surface in production)
  if (server && typeof server.get === 'function') {
    server.get(['/health', '/api/health'], (_req: any, res: any) => {
      if (isProd) {
        return res.json({
          status: 'ok',
          service: 'astrosaathi-api',
          timestamp: new Date().toISOString(),
        });
      }
      return res.json({
        status: 'ok',
        service: 'astrosaathi-api',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development',
        database: 'connected',
        firebaseAuthMode: FirebaseService.initMode,
        firebaseAuthNote: FirebaseService.initError || 'ok',
        astrologyProvider: process.env.USE_MOCK_PROVIDER === 'true' ? 'LocalAstrologyProvider' : 'AstrologyApiProvider',
        version: '1.0.0',
      });
    });
  }

  app.setGlobalPrefix('api/v1');
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`AstroSaathi API is running on: http://0.0.0.0:${port}/api/v1`);
}
bootstrap();
