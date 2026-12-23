import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { EntityNotFoundError, QueryFailedError } from 'typeorm';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();
    const path = request?.originalUrl || request?.url || '';

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Something went wrong on our server. Please try again shortly.';
    let errorLabel = 'Internal Server Error';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const rawMsg = (body as any).message;
        if (Array.isArray(rawMsg)) {
          message = rawMsg.join(', ');
        } else if (typeof rawMsg === 'string' && rawMsg.trim()) {
          message = rawMsg;
        } else if (typeof (body as any).error === 'string') {
          message = (body as any).error;
        }
        if (typeof (body as any).error === 'string') {
          errorLabel = (body as any).error;
        }
      }
      if (errorLabel === 'Internal Server Error' && statusCode < 500) {
        errorLabel = HttpStatus[statusCode] || 'Request Error';
      }
    } else if (exception instanceof EntityNotFoundError) {
      statusCode = HttpStatus.NOT_FOUND;
      errorLabel = 'Not Found';
      message = 'The requested record was not found.';
    } else if (exception instanceof QueryFailedError) {
      const driverCode = String((exception as any)?.driverError?.code || (exception as any)?.code || '');
      const rawErr = String((exception as any)?.message || '');
      if (driverCode === '22P02' || /invalid input syntax/i.test(rawErr)) {
        statusCode = HttpStatus.BAD_REQUEST;
        errorLabel = 'Bad Request';
        message = 'Invalid ID or input format provided.';
      } else if (driverCode === '23505' || /unique constraint/i.test(rawErr)) {
        statusCode = HttpStatus.CONFLICT;
        errorLabel = 'Conflict';
        message = 'This record already exists.';
      } else if (driverCode === '23503' || /foreign key constraint/i.test(rawErr)) {
        statusCode = HttpStatus.BAD_REQUEST;
        errorLabel = 'Bad Request';
        message = 'Referenced record does not exist.';
      } else if (driverCode === '22007' || driverCode === '22008' || /date\/time/i.test(rawErr)) {
        statusCode = HttpStatus.BAD_REQUEST;
        errorLabel = 'Bad Request';
        message = 'Invalid date or time format. Use YYYY-MM-DD and HH:mm.';
      } else {
        statusCode = HttpStatus.SERVICE_UNAVAILABLE;
        errorLabel = 'Database Busy';
        message = 'Database is momentarily busy. Please retry in a moment.';
      }
      this.logger.warn(`DB error (${driverCode || 'unknown'}) on ${request?.method} ${path}: ${rawErr.slice(0, 180)}`);
    } else if (exception instanceof SyntaxError) {
      statusCode = HttpStatus.BAD_REQUEST;
      errorLabel = 'Bad Request';
      message = 'Malformed JSON request body.';
    } else {
      const errMsg = exception instanceof Error ? exception.message : String(exception);
      const errStack = exception instanceof Error ? exception.stack : undefined;
      this.logger.error(`Unhandled error on ${request?.method} ${path}: ${errMsg}`, errStack);
    }

    if (response && typeof response.status === 'function' && !response.headersSent) {
      response.status(statusCode).json({
        success: false,
        statusCode,
        error: errorLabel,
        message,
        path,
        timestamp: new Date().toISOString(),
      });
    }
  }
}
