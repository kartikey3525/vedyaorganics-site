import { useEffect, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight, Minus, Plus, ShieldCheck, ShoppingBag, Trash2 } from 'lucide-react';
import { useCart, cartLineKey } from '@/hooks/use-ecommerce-cart';
import { useEcommerceCheckout } from '@/hooks/use-ecommerce-checkout';
import { formatCurrency, trackEcommerceEvent, EcommerceTrackingEvent } from '@/api/ecommerce-api';
import { COD_CHARGE_PAISE } from '@/lib/cod-pricing';

export function CartContent() {
	const cart = useCart();
	const checkout = useEcommerceCheckout();
	useEffect(() => {
		if (!cart.isLoading) {
			trackEcommerceEvent({
				event: EcommerceTrackingEvent.ViewCart,
				items: cart.lines.map(line => ({
					product: { id: line.productId, title: line.title },
					variant: { id: line.variantId, price_in_cents: line.priceInCents, currency_info: line.currencyInfo },
					quantity: line.quantity,
				})),
			});
		}
	}, [cart.isLoading, cart.lines]);

	const handleCheckout = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		void checkout.start();
	};
	const handleCodCheckout = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		void checkout.startCod({
			name: String(form.get('name') ?? ''), email: String(form.get('email') ?? ''), phone: String(form.get('phone') ?? ''),
			line1: String(form.get('line1') ?? ''), line2: String(form.get('line2') ?? ''),
			city: String(form.get('city') ?? ''), state: String(form.get('state') ?? ''), pincode: String(form.get('pincode') ?? ''),
		});
	};

	return (
		<section className="cart-content section-pad">
			<span className="eyebrow">YOUR GOLDEN RITUAL</span>
			<h1>THE TRADITION IN YOUR BAG.</h1>
			{cart.isLoading ? <p role="status">Loading your bag…</p> : !cart.lines.length ? (
				<div className="empty-bag">
					<ShoppingBag size={42} strokeWidth={1}/>
					<h2>An empty bag. A tradition waiting to be welcomed.</h2>
					<p>Bring home a little golden legacy.</p>
					<Link className="btn" to="/shop">Explore our ghee <ArrowUpRight size={18}/></Link>
				</div>
			) : (
				<div className="cart-grid">
					<div>
						{cart.lines.map(line => (
							<article className="cart-line" key={cartLineKey(line)}>
								{line.image && <img src={line.image} alt={line.title}/>}
								<div>
									<h2>{line.title}</h2>
									{line.variantTitle && <p>{line.variantTitle}</p>}
									<p>{formatCurrency(line.priceInCents, line.currencyInfo)}</p>
									<div className="quantity">
										<button type="button" aria-label={`Reduce ${line.title} quantity`} onClick={() => cart.setQuantity(cartLineKey(line), line.quantity - 1)}><Minus size={14}/></button>
										<span>{line.quantity}</span>
										<button type="button" aria-label={`Increase ${line.title} quantity`} onClick={() => cart.setQuantity(cartLineKey(line), line.quantity + 1)}><Plus size={14}/></button>
									</div>
								</div>
								<div className="cart-line-end">
									<strong>{formatCurrency(line.quantity * line.priceInCents, line.currencyInfo)}</strong>
									<button type="button" aria-label={`Remove ${line.title}`} onClick={() => cart.removeLine(cartLineKey(line))}><Trash2 size={18}/></button>
								</div>
							</article>
						))}
					</div>
					<aside className="cart-summary">
						<h2>Your order</h2>
						<div><span>Subtotal</span><strong>{formatCurrency(cart.totalInCents, cart.currencyInfo)}</strong></div>
						<div><span>Shipping</span><strong>Included</strong></div>
						<p>Shipping is included in the displayed prices. No extra delivery charge will be added at checkout.</p>
						<div><span>Total</span><strong>{formatCurrency(cart.totalInCents, cart.currencyInfo)}</strong></div>
						<form onSubmit={handleCheckout}>
							<p className="checkout-privacy">Add or select your delivery address securely in the Razorpay checkout window.</p>
							<button className="btn" type="submit" disabled={checkout.isBusy}>
								{checkout.status === 'checking' ? 'Preparing secure checkout…' : checkout.status === 'verifying' ? 'Verifying payment…' : 'Pay now'}
								<ArrowUpRight size={17}/>
							</button>
						</form>
						<details className="cod-checkout">
							<summary>Cash on delivery</summary>
							<p>Pay the ₹{COD_CHARGE_PAISE / 100} COD charge online now. Pay the full product amount to the courier on delivery.</p>
							<div><span>COD charge paid now</span><strong>₹{COD_CHARGE_PAISE / 100}</strong></div>
							<div><span>Due to courier</span><strong>{formatCurrency(cart.totalInCents, cart.currencyInfo)}</strong></div>
							<div><span>COD order total</span><strong>{formatCurrency(cart.totalInCents + COD_CHARGE_PAISE, cart.currencyInfo)}</strong></div>
							<form onSubmit={handleCodCheckout}>
								<label>Full name<input name="name" autoComplete="name" maxLength={150} required disabled={checkout.isBusy}/></label>
								<label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required disabled={checkout.isBusy}/></label>
								<label>Indian mobile number<input name="phone" type="tel" autoComplete="tel-national" inputMode="tel" maxLength={16} pattern="(?:\\+?91[ -]?)?[6-9][0-9]{9}" required disabled={checkout.isBusy}/></label>
								<label>Address line 1<input name="line1" autoComplete="address-line1" maxLength={255} required disabled={checkout.isBusy}/></label>
								<label>Address line 2 <span>(optional)</span><input name="line2" autoComplete="address-line2" maxLength={255} disabled={checkout.isBusy}/></label>
								<div className="cod-address-row">
									<label>City or district<input name="city" autoComplete="address-level2" maxLength={100} required disabled={checkout.isBusy}/></label>
									<label>State<input name="state" autoComplete="address-level1" maxLength={100} required disabled={checkout.isBusy}/></label>
								</div>
								<label>PIN code<input name="pincode" autoComplete="postal-code" inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} required disabled={checkout.isBusy}/></label>
								<button className="btn" type="submit" disabled={checkout.isBusy}>
									{checkout.status === 'checking' ? `Preparing ₹${COD_CHARGE_PAISE / 100} advance…` : checkout.status === 'opening' ? 'Opening secure payment…' : checkout.status === 'verifying' ? 'Verifying advance…' : `Pay ₹${COD_CHARGE_PAISE / 100} & place COD order`} <ArrowUpRight size={17}/>
								</button>
							</form>
						</details>
						{checkout.error && <p className="checkout-error" role="alert">{checkout.error}</p>}
						<p className="purchase-note"><ShieldCheck size={17}/> Payment is verified securely by Razorpay.</p>
						<Link className="underlined-link" to="/shop">Continue shopping</Link>
					</aside>
				</div>
			)}
		</section>
	);
}
