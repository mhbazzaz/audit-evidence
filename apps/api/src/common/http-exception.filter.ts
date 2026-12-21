import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { localeFromRequest, translateMessage, type Locale } from './locale';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { correlationId?: string; locale?: Locale }>();
    const locale = localeFromRequest(request);
    const prismaConflict =
      exception instanceof Prisma.PrismaClientKnownRequestError && exception.code === 'P2002';
    const jwtExpired =
      typeof exception === 'object' &&
      exception !== null &&
      'code' in exception &&
      (exception as { code?: string }).code === 'ERR_JWT_EXPIRED';
    const status = prismaConflict
      ? HttpStatus.CONFLICT
      : jwtExpired
        ? HttpStatus.UNAUTHORIZED
        : exception instanceof HttpException
          ? exception.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR;
    const payload = exception instanceof HttpException ? exception.getResponse() : null;
    const uniqueTarget =
      prismaConflict && Array.isArray(exception.meta?.target)
        ? exception.meta.target.join(', ')
        : 'code';
    const message = prismaConflict
      ? `A record with this ${uniqueTarget} already exists`
      : jwtExpired
        ? 'Session expired'
        : typeof payload === 'string'
          ? payload
          : payload && typeof payload === 'object' && 'message' in payload
            ? (payload as { message: string | string[] }).message
            : status === 500
              ? 'Unexpected server error'
              : 'Request failed';

    if (status >= 500) {
      this.logger.error(exception);
    }

    response.status(status).json({
      error: {
        status,
        message: translateMessage(message, locale),
        correlationId: request.correlationId ?? null,
      },
    });
  }
}
