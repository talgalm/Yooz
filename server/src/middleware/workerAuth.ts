import { Request, Response, NextFunction } from 'express';
import { readWorkerToken } from '../services/workerAccounts';

export function authenticateWorker(req: Request, res: Response, next: NextFunction): void {
  const token = req.headers['authorization']?.split(' ')[1];
  const worker = readWorkerToken(token);
  if (!worker) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  req.worker = worker;
  next();
}
