import { ShieldCheck, Truck, Leaf } from 'lucide-react';
import { EVERYDAY_GHEE_COPY } from '@/data/brand-copy';

export function ShopHero() {
 return <section className="shop-hero section-pad"><span className="eyebrow">THE VEDYA LEGACY</span><h1>Bring home a sacred tradition.</h1><p className="shop-intro">{EVERYDAY_GHEE_COPY} Choose the jar that belongs in your home and honour a cherished Indian tradition.</p><div className="shop-assurance"><span><ShieldCheck size={17} strokeWidth={1.5}/> Secure hosted checkout</span><span><Truck size={17} strokeWidth={1.5}/> Delivery shown at checkout</span><span><Leaf size={17} strokeWidth={1.5}/> Prepared with care</span></div></section>;
}
