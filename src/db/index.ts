import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = process.env['DATABASE_URL'];
    const useConnectionString = Boolean(databaseUrl && !process.env['SQL_HOST']);
    const isServerless = Boolean(process.env['NETLIFY'] || process.env['AWS_LAMBDA_FUNCTION_NAME']);
    const isLocalDb = Boolean(
      databaseUrl && (databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')),
    );

    global._postgresPool = new Pool(
      useConnectionString
        ? {
            connectionString: databaseUrl,
            ssl: isLocalDb ? false : { rejectUnauthorized: false },
            max: isServerless ? 3 : 10,
            idleTimeoutMillis: 10000,
            connectionTimeoutMillis: 15000,
          }
        : {
            host: process.env['SQL_HOST'],
            user: process.env['SQL_USER'],
            password: process.env['SQL_PASSWORD'],
            database: process.env['SQL_DB_NAME'],
            max: 10,
            connectionTimeoutMillis: 15000,
          },
    );

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
