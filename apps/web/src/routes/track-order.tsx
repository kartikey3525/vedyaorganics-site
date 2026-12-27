import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import type { Route } from './+types/track-order';
import { seo } from '@/lib/seo';
import { BRAND_IMAGE } from '@/constants/brand';
import { Link } from 'react-router';
import { readSavedOrders, removeSavedOrder, savedOrderHref, type SavedOrder } from '@/lib/saved-orders';

type TrackingOrder = {
	orderNumber: string; orderStatus: string; paymentMethod: string; paymentStatus: string; prepaidAmountPaise: number; codDuePaise: number;
	createdAt: string; shipmentStatus: string | null; awb: string | null; courier: string | null;
	trackingUrl: string | null; items: Array<{ name: string; quantity: number }>;
};

export function meta({ matches, location }: Route.MetaArgs) {
	return seo({ matches, location }, { title: 'Track Your Order | Vedya Organics',
		description: 'View the latest status of your Vedya Organics order.', image: BRAND_IMAGE, noindex: true });
}

export default function TrackOrderPage() {
	const [params] = useSearchParams();
	const orderFromLink = params.get('order') ?? '';
	const tokenFromLink = params.get('token') ?? '';
	const [orderNumber, setOrderNumber] = useState(orderFromLink);
	const [token, setToken] = useState(tokenFromLink);
	const [order, setOrder] = useState<TrackingOrder | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [savedOrders, setSavedOrders] = useState<SavedOrder[]>([]);
	useEffect(() => { setSavedOrders(readSavedOrders()); }, []);

	const lookup = useCallback(async (number: string, accessToken: string) => {
		if (!number.trim() || !accessToken.trim()) return;
		setBusy(true);
		setError('');
		try {
			const response = await fetch('/api/track-order', { method: 'POST', headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ order_number: number.trim(), token: accessToken.trim() }) });
			const result = await response.json().catch(() => ({})) as { order?: TrackingOrder; error?: string; message?: string };
			if (!response.ok || !result.order) throw new Error(result.error || result.message || 'Tracking is temporarily unavailable.');
			setOrder(result.order);
		} catch (caught) {
			setOrder(null);
			setError(caught instanceof Error ? caught.message : 'Tracking is temporarily unavailable.');
		} finally { setBusy(false); }
	}, []);

	useEffect(() => {
		if (orderFromLink && tokenFromLink) void lookup(orderFromLink, tokenFromLink);
	}, [orderFromLink, tokenFromLink, lookup]);

	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		void lookup(orderNumber, token);
	};

	const status = (order?.orderStatus ?? '').toLowerCase();
	const terminal = status.includes('return') || status.includes('cancel');
	const stages = ['Order confirmed', 'Preparing shipment', 'Picked up', 'In transit', 'Delivered'];
	const stageIndex = status.includes('deliver') ? 4 : status.includes('transit') ? 3 : status.includes('picked') ? 2
		: status.includes('preparing') ? 1 : status.includes('confirm') ? 0 : -1;

	return <main className="track-order section-pad">
		<span className="eyebrow">VEDYA ORGANICS</span>
		<h1>TRACK YOUR ORDER</h1>
		<p>Use the private tracking link from your order confirmation to view its latest status.</p>
		{!orderFromLink && savedOrders.length > 0 && <section className="saved-orders-list" aria-label="Orders saved in this browser">
			<h2>Saved on this device</h2>
			<ul>{savedOrders.map(entry => <li key={entry.orderNumber}>
				<Link className="underlined-link" to={savedOrderHref(entry)}>Track {entry.orderNumber}</Link>
				<button type="button" onClick={() => setSavedOrders(removeSavedOrder(entry.orderNumber))}>Remove</button>
			</li>)}</ul>
		</section>}
		{!order && <form className="track-order-form" onSubmit={submit}>
			<label>Order number<input value={orderNumber} onChange={event => setOrderNumber(event.target.value)} autoComplete="off" required/></label>
			<label>Private tracking code<input value={token} onChange={event => setToken(event.target.value)} autoComplete="off" required/></label>
			<button className="btn" type="submit" disabled={busy}>{busy ? 'Loading order…' : 'View order status'}</button>
		</form>}
		{error && <p className="checkout-error" role="alert">{error}</p>}
		{order && <section className="track-order-card" aria-live="polite">
			<h2>Order {order.orderNumber}</h2>
			<p>Placed {new Date(order.createdAt).toLocaleDateString()}</p>
			<p><strong>Payment:</strong> {order.paymentMethod === 'cod_advance' ? `COD with ₹${order.prepaidAmountPaise / 100} advance` : order.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online'} — {order.paymentStatus.replaceAll('_', ' ')}</p>
			{order.paymentMethod === 'cod_advance' && <p>₹{(order.prepaidAmountPaise / 100).toFixed(2)} paid online. ₹{(order.codDuePaise / 100).toFixed(2)} due to the courier.</p>}
			{terminal ? <p className="track-terminal">{order.orderStatus}</p> : <ol className="tracking-stages">
				{stages.map((stage, index) => <li key={stage} className={index <= stageIndex ? 'is-complete' : ''}>
					<span aria-hidden="true">{index <= stageIndex ? '✓' : index + 1}</span>{stage}
				</li>)}
			</ol>}
			{order.courier && <p><strong>Courier:</strong> {order.courier}</p>}
			{order.awb && <p><strong>AWB:</strong> {order.awb}</p>}
			{order.trackingUrl && <a className="underlined-link" href={order.trackingUrl} target="_blank" rel="noreferrer">Open courier tracking</a>}
			<h3>Items</h3>
			<ul>{order.items.map((item, index) => <li key={`${item.name}-${index}`}>{item.quantity} × {item.name}</li>)}</ul>
		</section>}
	</main>;
}
