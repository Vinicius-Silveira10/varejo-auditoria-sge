import 'dotenv/config';
import { validateEnv } from './config/env.validation';
import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import * as express from 'express';
import type { Server as HttpServer } from 'http';
import { AppModule } from './app.module';
import { GlobalExceptionFilter } from './infrastructure/http/filters/http-exception.filter';

async function bootstrap() {
  // Valida todas as variáveis obrigatórias ANTES de qualquer inicialização.
  // Se DATABASE_URL ou JWT_SECRET estiverem ausentes, o processo encerra com erro explícito.
  const env = validateEnv();
  process.env.DATABASE_URL = env.DATABASE_URL;

  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.enableShutdownHooks();

  app.use(express.json({ limit: '3mb' }));
  app.use(express.urlencoded({ extended: true, limit: '3mb' }));

  // CORS: origens explícitas lidas de ALLOWED_ORIGINS (separadas por vírgula).
  // NUNCA usar wildcard com credentials: true — browsers rejeitam por spec.
  app.use(cookieParser());
  app.enableCors({
    origin: env.ALLOWED_ORIGINS,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());

  if (process.env.NODE_ENV === 'development') {
    const config = new DocumentBuilder()
      .setTitle('SGE - Sistema de Gestão de Estoque')
      .setDescription(
        'Documentação técnica da API de Logística NEXUS Software.',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api', app, document);
  }

  const httpServer = app.getHttpServer() as HttpServer;
  httpServer.requestTimeout = 30_000;
  httpServer.headersTimeout = 15_000;
  httpServer.keepAliveTimeout = 10_000;

  await app.listen(env.PORT);
}
bootstrap().catch((error: unknown) => {
  const logger = new Logger('Bootstrap');
  logger.error(
    'Falha crítica ao iniciar a aplicação.',
    error instanceof Error ? error.stack : String(error),
  );
  process.exit(1);
});
