import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ShoppingBag, Check, Minus, Plus, ShieldCheck } from 'lucide-react';
import { type Product, EcommerceTrackingEvent, trackEcommerceEvent } from '@/api/ecommerce-api';
import { useProductOptions } from '@/hooks/use-product-options';
import { useCart, cartLineFromVariant } from '@/hooks/use-ecommerce-cart';
import { BILONA_METHOD_COPY, EVERYDAY_GHEE_COPY } from '@/data/brand-copy';
import { ProductEducation } from '@/components/product/product-education';

export function ProductDetail({product}: {product:Product}) {
 const picker = useProductOptions(product);
 const cart = useCart();
 const [quantity,setQuantity] = useState(1);
 const [added,setAdded] = useState(false);
 const [imageIndex,setImageIndex] = useState(0);
 const images = [...product.images].sort((a,b)=>a.order-b.order);
 const variant = picker.variant;
 const isBilona = product.title.toLowerCase().includes('bilona');
 useEffect(()=>{if(variant)trackEcommerceEvent({event:EcommerceTrackingEvent.ViewItem,items:[{product,variant,quantity:1}]});},[product,variant]);
 const add = ()=>{if(!variant || !picker.canAddToCart || !product.purchasable) return;cart.addLine(cartLineFromVariant({product,variant,quantity}));setAdded(true);};

 return <section className="product-detail section-pad"><Link className="back-link" to="/shop"><ArrowLeft size={16}/> Back to the collection</Link><div className="detail-grid"><div><div className="detail-image">{(images[imageIndex]?.url || product.image) && <img src={images[imageIndex]?.url || product.image} alt={product.title}/>}</div>{images.length>1 && <div className="thumbnails">{images.map((image,i)=><button key={image.url} onClick={()=>setImageIndex(i)} aria-label={`View image ${i+1}`} aria-pressed={imageIndex===i}><img src={image.url} alt=""/></button>)}</div>}</div><div className="detail-copy"><span className="eyebrow">THE VEDYA GOLDEN RITUAL</span><h1>{product.title}</h1><p className="detail-price">{variant?.sale_price_formatted || variant?.price_formatted || product.price_formatted} {variant?.sale_price_formatted && <del>{variant.price_formatted}</del>}</p><div className="product-summary"><p>{EVERYDAY_GHEE_COPY}</p>{isBilona && <p>{BILONA_METHOD_COPY}</p>}</div>{product.options.map(option=><fieldset className="option-set" key={option.id}><legend>{option.title}</legend>{[...new Set(option.values.map(v=>v.value))].map(value=><button className="option-chip" key={value} aria-pressed={picker.selection[option.id]===value} disabled={!picker.isValueAvailable(option.id,value)} onClick={()=>{picker.select(option.id,value);setQuantity(1);setAdded(false);}}>{value}</button>)}</fieldset>)}<div className="buy-row"><div className="quantity"><button aria-label="Reduce quantity" disabled={quantity<=1} onClick={()=>setQuantity(q=>q-1)}><Minus size={16}/></button><span>{quantity}</span><button aria-label="Increase quantity" disabled={picker.maxQuantity!==null && quantity>=picker.maxQuantity} onClick={()=>setQuantity(q=>q+1)}><Plus size={16}/></button></div><button className="btn" disabled={!picker.canAddToCart || !product.purchasable || cart.isLoading} onClick={add}>{added ? <Check size={18}/> : <ShoppingBag size={18}/>} {!product.purchasable || !picker.canAddToCart ? 'Currently unavailable' : added ? 'Added to your bag' : 'Add to bag'}</button></div>{added && <p role="status">Your golden ritual is in the bag. <Link className="underlined-link" to="/cart">View bag</Link></p>}<p className="purchase-note"><ShieldCheck size={17}/> Secure checkout · Shipping included</p><ProductEducation isBilona={isBilona} additionalInfo={product.additional_info}/></div></div></section>;
}
