import { Link, NavLink, useNavigation } from 'react-router';
import { ShoppingBag, Menu, X } from 'lucide-react';
import { useCart } from '@/hooks/use-ecommerce-cart';
import { useDisclosure } from '@/hooks/use-disclosure';

export function SiteHeader() {
 const cart = useCart();
 const menu = useDisclosure({ closeOnNavigate: true });
 const navigation = useNavigation();
 return <><div className="announcement">A divine gift, cherished for generations <span>•</span> Secure checkout</div><header className="site-header"><Link to="/" className="brand" aria-label="Vedya Organics home"><img className="brand-logo" src="/vedya-logo.png" alt="Vedya Organics"/></Link><nav className="desktop-nav" aria-label="Main navigation"><NavLink to="/shop">Shop ghee</NavLink><a href="/#our-story">Our heritage</a><a href="/#ghee-guide">Ghee guide</a></nav><div className="header-actions"><Link to="/cart" className="bag-link"><ShoppingBag size={18}/><span>Bag</span><span className="bag-count">{cart.isLoading ? '–' : cart.lines.length}</span></Link><button className="mobile-menu" {...menu.triggerProps} onClick={menu.toggle} aria-label="Toggle navigation">{menu.isOpen ? <X/> : <Menu/>}</button></div>{menu.isOpen && <nav className="mobile-panel" {...menu.panelProps}><Link to="/shop" onClick={menu.close}>Shop ghee</Link><a href="/#our-story" onClick={menu.close}>Our heritage</a><a href="/#ghee-guide" onClick={menu.close}>Ghee guide</a></nav>}</header>{navigation.state === 'loading' && <div className="route-loading" role="status">Loading…</div>}</>;
}
