import { Request, Response, NextFunction } from 'express';
import { checkWorkerToken } from '../services/workerAccounts';

export async function authenticateWorker(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = req.headers['authorization']?.split(' ')[1];
  try {
    const worker = await checkWorkerToken(token);
    if (!worker) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    req.worker = worker;
  } catch (err) {
    next(err);
    return;
  }
  next();
}
