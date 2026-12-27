import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { saveOrderLink } from '@/lib/saved-orders';

export function SavedOrderNotice({ trackingHref }: { trackingHref: string }) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [saved, setSaved] = useState<boolean | null>(null);
	useEffect(() => {
		const url = new URL(trackingHref, window.location.origin);
		const order = url.searchParams.get('order') ?? '';
		const token = url.searchParams.get('token') ?? '';
		setSaved(url.origin === window.location.origin && url.pathname === '/track-order' && saveOrderLink(order, token));
		if (dialog.current && !dialog.current.open) dialog.current.showModal();
	}, [trackingHref]);
	return <dialog ref={dialog} className="saved-order-dialog" aria-labelledby="saved-order-title" aria-describedby="saved-order-description">
		<h2 id="saved-order-title">{saved ? 'Tracking link saved' : 'Save your tracking link'}</h2>
		<p id="saved-order-description">{saved
			? 'Your order is saved in this browser. Find it anytime under Track your order in the website footer.'
			: 'Your browser could not save this order. Open the tracking page and bookmark it to keep the link.'}</p>
		<div className="saved-order-actions">
			<Link className="btn" to={trackingHref} onClick={() => dialog.current?.close()}>Track your order</Link>
			<button type="button" className="underlined-link" onClick={() => dialog.current?.close()}>Close</button>
		</div>
	</dialog>;
}
