import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { localeFromRequest, type Locale } from './locale';

@Injectable()
export class LocaleMiddleware implements NestMiddleware {
  use(req: Request & { locale?: Locale }, _res: Response, next: NextFunction) {
    req.locale = localeFromRequest(req);
    next();
  }
}
