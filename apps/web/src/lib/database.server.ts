import mysql, { type Pool } from 'mysql2/promise';

let pool: Pool | undefined;

// This release only checks the connection. Enable in a later tested release.
const orderSavingReleased = false;

export function orderDatabaseEnabled(): boolean {
	return orderSavingReleased && process.env.ORDER_DATABASE_ENABLED === 'true';
}

export function getOrderDatabase(): Pool {
	if (pool) return pool;
	const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
	const port = Number(process.env.DB_PORT ?? 3306);
	if (!DB_HOST || !DB_USER || !DB_PASSWORD || !DB_NAME || !Number.isInteger(port) || port < 1 || port > 65535) {
		throw new Error('Order database configuration is incomplete');
	}
	pool = mysql.createPool({ host: DB_HOST, port, user: DB_USER, password: DB_PASSWORD,
		database: DB_NAME, connectionLimit: 5, waitForConnections: true });
	return pool;
}
