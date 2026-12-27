import { useCallback, useState } from 'react';
import { type CartLine, useCart } from '@/hooks/use-ecommerce-cart';
import { useStateResetOnBack } from '@/hooks/use-state-reset-on-back';
import { COD_CHARGE_PAISE } from '@/lib/cod-pricing';

export type CheckoutStatus = 'idle' | 'checking' | 'opening' | 'verifying';

type CreateOrderResponse = {
	order_id: string;
	amount: number;
	currency: string;
	key_id: string;
	name: string;
	description: string;
};

type RazorpaySuccessResponse = {
	razorpay_order_id: string;
	razorpay_payment_id: string;
	razorpay_signature: string;
};

export type CodDeliveryInput = {
	name: string; email: string; phone: string; line1: string; line2: string;
	city: string; state: string; pincode: string;
};

type RazorpayInstance = {
	open: () => void;
	on: (event: 'payment.failed', handler: (response: { error?: { description?: string } }) => void) => void;
};

type RazorpayCheckoutOptions = {
	key: string;
	amount: number;
	currency: string;
	name: string;
	description: string;
	order_id: string;
	theme: { color: string };
	config: { display: { language: 'en' } };
	modal: { ondismiss: () => void };
	handler: (response: RazorpaySuccessResponse) => void;
};

declare global {
	interface Window {
		Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
	}
}

const loadRazorpayCheckout = (): Promise<void> => new Promise((resolve, reject) => {
	if (window.Razorpay) {
		resolve();
		return;
	}

	const existing = document.getElementById('razorpay-checkout-js') as HTMLScriptElement | null;
	const script = existing ?? document.createElement('script');
	const onLoad = () => window.Razorpay ? resolve() : reject(new Error('Razorpay checkout could not be loaded.'));
	const onError = () => reject(new Error('Could not load Razorpay. Check your connection and try again.'));

	script.addEventListener('load', onLoad, { once: true });
	script.addEventListener('error', onError, { once: true });
	if (!existing) {
		script.id = 'razorpay-checkout-js';
		script.src = 'https://checkout.razorpay.com/v1/checkout.js';
		script.async = true;
		document.head.appendChild(script);
	}
});

const responseError = async (response: Response): Promise<string> => {
	const body = await response.json().catch(() => null) as { error?: string; message?: string } | null;
	return body?.error || body?.message || 'Secure checkout could not be started. Please try again.';
};

export function useEcommerceCheckout() {
	const { lines, clear, totalInCents, currencyInfo } = useCart();
	const [status, setStatus] = useStateResetOnBack<CheckoutStatus>('idle');
	const [error, setError] = useState<string | null>(null);

	const start = useCallback(async () => {
		if (!lines.length || status !== 'idle') return;

		setStatus('checking');
		setError(null);

		try {
			const orderResponse = await fetch('/api/create-order', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					items: lines.map((line: CartLine) => ({
						productId: line.productId,
						variantId: line.variantId,
						quantity: line.quantity,
					})),
				}),
			});
			if (!orderResponse.ok) throw new Error(await responseError(orderResponse));

			const order = await orderResponse.json() as CreateOrderResponse;
			if (currencyInfo?.code?.toUpperCase() !== 'INR' || order.amount !== totalInCents) {
				throw new Error('The bag price or currency has changed. Refresh your bag and review the updated total before paying.');
			}
			setStatus('opening');
			await loadRazorpayCheckout();

			if (!window.Razorpay) throw new Error('Razorpay checkout is unavailable. Please try again.');

			const checkout = new window.Razorpay({
				key: order.key_id,
				amount: order.amount,
				currency: order.currency,
				name: order.name,
				description: order.description,
				order_id: order.order_id,
				theme: { color: '#28543a' },
				config: { display: { language: 'en' } },
				modal: {
					ondismiss: () => {
						setStatus('idle');
						setError('Payment was cancelled. Your bag is still saved.');
					},
				},
				handler: async payment => {
					setStatus('verifying');
					setError(null);

					try {
						const verification = await fetch('/api/verify-payment', {
							method: 'POST',
							headers: { 'Content-Type': 'application/json' },
							body: JSON.stringify(payment),
						});
						if (!verification.ok) throw new Error(await responseError(verification));
						const result = await verification.json() as {
							order_record_pending?: boolean; order_number?: string; tracking_token?: string;
						};

						clear();
						const tracking = result.order_number && result.tracking_token
							? `&order=${encodeURIComponent(result.order_number)}&token=${encodeURIComponent(result.tracking_token)}` : '';
						window.location.assign(`/checkout/success?payment=razorpay${result.order_record_pending ? '&record=pending' : ''}${tracking}`);
					} catch (verificationError) {
						setError(verificationError instanceof Error ? verificationError.message : 'We could not verify the payment. Please contact Vedya before retrying.');
						setStatus('idle');
					}
				},
			});

			checkout.on('payment.failed', result => {
				setError(result.error?.description || 'Payment did not go through. Your bag is still saved.');
				setStatus('idle');
			});
			checkout.open();
		} catch (checkoutError) {
			setError(checkoutError instanceof Error ? checkoutError.message : 'Secure checkout could not be started. Please try again.');
			setStatus('idle');
		}
	}, [lines, clear, totalInCents, currencyInfo, status]);

	const startCod = useCallback(async (delivery: CodDeliveryInput) => {
		if (!lines.length || status !== 'idle') return;
		setStatus('checking');
		setError(null);
		try {
			const response = await fetch('/api/create-order', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					payment_method: 'cod',
					delivery,
					items: lines.map((line: CartLine) => ({ productId: line.productId, variantId: line.variantId, quantity: line.quantity })),
				}),
			});
			if (!response.ok) throw new Error(await responseError(response));
			const order = await response.json() as CreateOrderResponse;
			if (order.amount !== COD_CHARGE_PAISE || order.currency !== 'INR') throw new Error('The COD advance amount could not be confirmed. Please contact Vedya before retrying.');
			setStatus('opening');
			await loadRazorpayCheckout();
			if (!window.Razorpay) throw new Error('Razorpay checkout is unavailable. Please try again.');
			const checkout = new window.Razorpay({
				key: order.key_id, amount: order.amount, currency: order.currency, name: order.name,
				description: order.description, order_id: order.order_id, theme: { color: '#28543a' },
				config: { display: { language: 'en' } },
				modal: { ondismiss: () => { setStatus('idle'); setError('Payment was cancelled. Your bag is still saved.'); } },
				handler: async payment => {
					setStatus('verifying');
					setError(null);
					try {
						const verification = await fetch('/api/verify-payment', {
							method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payment),
						});
						if (!verification.ok) throw new Error(await responseError(verification));
						const result = await verification.json() as {
							order_record_pending?: boolean; order_number?: string; tracking_token?: string;
						};
						clear();
						const tracking = result.order_number && result.tracking_token
							? `&order=${encodeURIComponent(result.order_number)}&token=${encodeURIComponent(result.tracking_token)}` : '';
						window.location.assign(`/checkout/success?payment=cod${result.order_record_pending ? '&record=pending' : ''}${tracking}`);
					} catch (verificationError) {
						setError(verificationError instanceof Error ? verificationError.message : 'We could not verify the advance. Please contact Vedya before retrying.');
						setStatus('idle');
					}
				},
			});
			checkout.on('payment.failed', result => {
				setError(result.error?.description || `The ₹${COD_CHARGE_PAISE / 100} advance payment did not go through. Your bag is still saved.`);
				setStatus('idle');
			});
			checkout.open();
		} catch (checkoutError) {
			setError(checkoutError instanceof Error ? checkoutError.message : 'We could not start the COD advance payment. Please try again.');
			setStatus('idle');
		}
	}, [lines, clear, status]);

	return {
		start,
		startCod,
		status,
		isBusy: status !== 'idle',
		error,
	};
}
