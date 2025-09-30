import { nanoid } from 'nanoid';
import type { Request, Response, NextFunction } from 'express';
import type { Logger } from '../../config/logger/logger';

function requestIdMiddleware(logger: Logger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const requestId = nanoid();
    req.requestId = requestId;
    logger.setRequestId(requestId);
    next();
  };
}

export default requestIdMiddleware;