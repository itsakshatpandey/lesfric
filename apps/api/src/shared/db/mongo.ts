import mongoose, { type Connection } from 'mongoose';
import type { Logger } from '../logger.js';

export type { Connection };

export async function connectMongo(url: string, logger: Logger): Promise<Connection> {
  mongoose.set('strictQuery', true);
  const conn = await mongoose.createConnection(url, { serverSelectionTimeoutMS: 5000 }).asPromise();
  logger.info({ db: conn.name }, 'mongo connected');
  conn.on('disconnected', () => {
    logger.warn('mongo disconnected');
  });
  conn.on('reconnected', () => {
    logger.info('mongo reconnected');
  });
  return conn;
}

export async function pingMongo(conn: Connection, timeoutMs = 2000): Promise<boolean> {
  const db = conn.db;
  if (!db || conn.readyState !== mongoose.ConnectionStates.connected) return false;
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      db.admin().ping(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('ping timeout'));
        }, timeoutMs);
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function closeMongo(conn: Connection): Promise<void> {
  await conn.close();
}
