import { useEffect } from 'react';
import { Link } from 'react-router';
import { Check, ArrowUpRight, ShoppingBag } from 'lucide-react';
import { useCart } from '@/hooks/use-ecommerce-cart';
import { SavedOrderNotice } from '@/components/saved-order-notice';

export function CheckoutResult({ success, recordPending = false, cashOnDelivery = false, trackingHref }: {
	success: boolean; recordPending?: boolean; cashOnDelivery?: boolean; trackingHref?: string;
}) {
	const { isLoading, clear } = useCart();
	useEffect(() => { if (success && !isLoading) clear(); }, [success, isLoading, clear]);
	const heading = recordPending ? 'PAYMENT RECEIVED.'
		: cashOnDelivery ? 'YOUR COD ORDER IS CONFIRMED.'
		: success ? 'A LITTLE GOLD IS ON ITS WAY.' : 'YOUR BAG IS WAITING.';
	const message = recordPending
		? 'Your payment was received, but the order record needs confirmation. Please contact Vedya before making another payment.'
		: cashOnDelivery
			? 'Thank you. Your ₹100 advance was paid, and your COD order is confirmed. The remaining balance is due on delivery.'
			: success
				? 'Thank you for your purchase. Your order is confirmed, and your receipt will be sent to the email provided at checkout.'
				: 'Checkout was cancelled. Nothing was charged, and your bag is still intact.';
	return <main className="checkout-result section-pad">
		{success ? <Check size={44} strokeWidth={1}/> : <ShoppingBag size={44} strokeWidth={1}/>}
		<span className="eyebrow">VEDYA ORGANICS</span>
		<h1>{heading}</h1>
		<p>{message}</p>
		<Link className="btn" to={success ? '/shop' : '/cart'}>
			{success ? 'Back to the collection' : 'Return to your bag'}<ArrowUpRight size={18}/>
		</Link>
		{success && trackingHref && <p><Link className="underlined-link" to={trackingHref}>Track your order</Link></p>}
		{success && !recordPending && trackingHref && <SavedOrderNotice trackingHref={trackingHref}/>}
	</main>;
}
