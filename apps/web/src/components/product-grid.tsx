import { Link } from 'react-router';
import { ArrowUpRight } from 'lucide-react';
import type { ProductListItem } from '@/api/ecommerce-api';
import { GHEE_CARD_COPY } from '@/data/brand-copy';

export function ProductGrid({products, title = 'A LIVING LEGACY OF GOLD.', full = false, showHeading = true}: {products: ProductListItem[]; title?: string; full?: boolean; showHeading?: boolean}) {
 return <section className="collection section-pad" id="collection">{showHeading && <div className="section-heading"><div><span className="eyebrow">02 / THE VEDYA COLLECTION</span>{full ? <h1>{title}</h1> : <h2>{title}</h2>}</div>{!full && <Link className="underlined-link" to="/shop">Explore our jars <ArrowUpRight size={16}/></Link>}</div>}{!products.length ? <p>Our jars are currently unavailable. Please visit again soon.</p> : <div className="product-grid">{products.filter(p=>p.url_handle).map((p,i)=><article className="product-card" key={p.id}><Link to={`/product/${p.url_handle}`} className="product-image" aria-label={`View ${p.title}`}>
 {p.image ? <img src={p.image} alt={p.title} loading="lazy"/> : <span className="product-image-fallback" aria-hidden="true">Vedya<br/>Organics</span>}
 <span className="product-index">0{i+1}</span>{p.ribbon_text && <span className="ribbon">{p.ribbon_text}</span>}<span className="product-arrow" aria-hidden="true"><ArrowUpRight size={20}/></span></Link><div className="product-meta"><Link to={`/product/${p.url_handle}`}><h3>{p.title}</h3></Link><span>{p.price_formatted}</span></div><p>{p.title.toLowerCase().includes('gift') ? 'A sacred gift to share across generations.' : GHEE_CARD_COPY}</p><Link className="underlined-link" to={`/product/${p.url_handle}`}>{p.purchasable ? 'Choose your jar' : 'View details'} <ArrowUpRight size={14}/></Link></article>)}</div>}<p className="collection-note">From everyday offerings to festive preparations, let tradition grace your home.</p></section>;
}
