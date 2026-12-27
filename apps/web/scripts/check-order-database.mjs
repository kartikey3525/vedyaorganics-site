import mysql from 'mysql2/promise';

const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
const port = Number(process.env.DB_PORT ?? 3306);

if (!DB_HOST || !DB_USER || !DB_PASSWORD || !DB_NAME || !Number.isInteger(port) || port < 1 || port > 65535) {
	console.error('Database settings are incomplete. Set DB_HOST, DB_PORT, DB_USER, DB_PASSWORD and DB_NAME.');
	process.exitCode = 1;
} else {
	let connection;
	let stage = 'connection';
	try {
		connection = await mysql.createConnection({ host: DB_HOST, port, user: DB_USER, password: DB_PASSWORD,
			database: DB_NAME, connectTimeout: 10000 });
		stage = 'orders';
		await connection.query('SELECT id, razorpay_order_id, payment_status, prepaid_amount_paise, cod_due_paise FROM orders LIMIT 0');
		stage = 'order_items';
		await connection.query('SELECT id, order_id, unit_price_paise FROM order_items LIMIT 0');
		stage = 'shipments';
		await connection.query('SELECT id, order_id, shipment_status, pickup_requested_at FROM shipments LIMIT 0');
		stage = 'fulfillment_jobs';
		await connection.query('SELECT id, order_id, state, attempt_count, next_attempt_at, lease_expires_at FROM fulfillment_jobs LIMIT 0');
		stage = 'order_status_history';
		await connection.query('SELECT id, order_id, status FROM order_status_history LIMIT 0');
		stage = 'cod_advance_intents';
		await connection.query('SELECT id, razorpay_order_id, total_paise, deposit_paise, status FROM cod_advance_intents LIMIT 0');
		console.log('VEDYA order database connected. All six required tables and COD advance columns are available.');
	} catch (error) {
		const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,64}$/.test(error.code) ? error.code : 'UNKNOWN';
		console.error(`Database check failed. Stage: ${stage}. Code: ${code}.`);
		process.exitCode = 1;
	} finally {
		if (connection) await connection.end();
	}
}
