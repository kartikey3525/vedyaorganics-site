import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight, Minus, Plus, ShieldCheck, ShoppingBag, Trash2 } from 'lucide-react';
import { useCart, cartLineKey } from '@/hooks/use-ecommerce-cart';
import { useEcommerceCheckout, type CustomerDetails } from '@/hooks/use-ecommerce-checkout';
import { formatCurrency, trackEcommerceEvent, EcommerceTrackingEvent } from '@/api/ecommerce-api';

const EMPTY_CUSTOMER: CustomerDetails = {
	name: '',
	email: '',
	phone: '',
	address1: '',
	address2: '',
	postOffice: '',
	city: '',
	state: '',
	postalCode: '',
};

export function CartContent() {
	const cart = useCart();
	const checkout = useEcommerceCheckout();
	const [customer, setCustomer] = useState(EMPTY_CUSTOMER);
	const [pincodeStatus, setPincodeStatus] = useState<'idle' | 'loading' | 'error'>('idle');
	const [pincodeMessage, setPincodeMessage] = useState('');
	const [postOffices, setPostOffices] = useState<Array<{name:string;district:string;state:string;block:string;pincode:string}>>([]);

	const lookupPincode = async (pincode: string) => {
		if (!/^\d{6}$/.test(pincode)) {
			setPostOffices([]);
			setPincodeStatus('idle');
			setPincodeMessage('');
			return;
		}

		setPincodeStatus('loading');
		setPincodeMessage('');
		try {
			const response = await fetch('/api/pincode', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ pincode }),
			});
			const data = await response.json() as { offices?: typeof postOffices; error?: string };
			if (!response.ok || !data.offices?.length) throw new Error(data.error || 'PIN code lookup failed. Enter your address manually.');
			setPostOffices(data.offices);
			const office = data.offices[0];
			setCustomer(current => ({
				...current,
				postOffice: data.offices!.length === 1 ? office.name : current.postOffice,
				city: office.district,
				state: office.state,
			}));
			setPincodeStatus('idle');
			setPincodeMessage(data.offices.length === 1 ? `Found ${office.name} post office. Check or edit the address details.` : 'Choose the correct post office; district and state have been filled for review.');
		} catch (error) {
			setPincodeStatus('error');
			setPincodeMessage(error instanceof Error ? error.message : 'PIN code lookup failed. Enter your address manually.');
		}
	};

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
		void checkout.start(customer);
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
							<fieldset className="checkout-address">
								<legend>Delivery details</legend>
								<label>Full name<input required autoComplete="name" value={customer.name} onChange={event => setCustomer(current => ({ ...current, name: event.target.value }))}/></label>
								<label>Email address<input required type="email" autoComplete="email" value={customer.email} onChange={event => setCustomer(current => ({ ...current, email: event.target.value }))}/></label>
								<label>Indian mobile number<input required type="tel" autoComplete="tel-national" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} placeholder="9876543210" value={customer.phone} onChange={event => setCustomer(current => ({ ...current, phone: event.target.value.replace(/\D/g, '').slice(0, 10) }))}/><span>+91 country code will be added for payment. Guest checkout is available.</span></label>
								<label>House / flat number and street<input required autoComplete="address-line1" value={customer.address1} onChange={event => setCustomer(current => ({ ...current, address1: event.target.value }))}/></label>
								<label>Building, area or landmark <span>(optional)</span><input autoComplete="address-line2" value={customer.address2} onChange={event => setCustomer(current => ({ ...current, address2: event.target.value }))}/></label>
								<div className="checkout-address-row">
									<label>City / district<input required autoComplete="address-level2" value={customer.city} onChange={event => setCustomer(current => ({ ...current, city: event.target.value }))}/></label>
									<label>State<input required autoComplete="address-level1" value={customer.state} onChange={event => setCustomer(current => ({ ...current, state: event.target.value }))}/></label>
								</div>
								<label>Indian PIN code<input required autoComplete="postal-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={customer.postalCode} onChange={event => { const pincode = event.target.value.replace(/\D/g, '').slice(0, 6); setCustomer(current => ({ ...current, postalCode: pincode })); if (pincode.length < 6) { setPostOffices([]); setPincodeMessage(''); setPincodeStatus('idle'); } }} onBlur={event => void lookupPincode(event.target.value)}/></label>
								{pincodeStatus === 'loading' && <p role="status">Looking up PIN code…</p>}
								{pincodeMessage && <p role={pincodeStatus === 'error' ? 'alert' : 'status'}>{pincodeMessage}</p>}
								{postOffices.length > 1 && <label>Post office<select required value={postOffices.some(office => office.name === customer.postOffice) ? customer.postOffice : ''} onChange={event => { const office = postOffices.find(item => item.name === event.target.value); if (office) setCustomer(current => ({ ...current, postOffice: office.name, city: office.district, state: office.state })); }}><option value="">Choose a post office</option>{postOffices.map((office, index) => <option key={`${office.name}-${index}`} value={office.name}>{office.name}{office.block ? ` · ${office.block}` : ''} · {office.district}</option>)}</select></label>}
							</fieldset>
							<p className="checkout-privacy">Your delivery details are securely shared with Razorpay to help process and fulfill your order.</p>
							<button className="btn" type="submit" disabled={checkout.isBusy}>
								{checkout.status === 'checking' ? 'Preparing secure checkout…' : checkout.status === 'verifying' ? 'Verifying payment…' : 'Pay securely with Razorpay'}
								<ArrowUpRight size={17}/>
							</button>
						</form>
						{checkout.error && <p className="checkout-error" role="alert">{checkout.error}</p>}
						<p className="purchase-note"><ShieldCheck size={17}/> Payment is verified securely by Razorpay.</p>
						<Link className="underlined-link" to="/shop">Continue shopping</Link>
					</aside>
				</div>
			)}
		</section>
	);
}
