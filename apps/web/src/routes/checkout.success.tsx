import type { Route } from './+types/checkout.success';
import { seo } from '@/lib/seo';
import { CheckoutResult } from '@/components/checkout-result';
import { BRAND_IMAGE } from '@/constants/brand';
import { useSearchParams } from 'react-router';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Thank You | Vedya Organics',description:'Thank you for your Vedya Organics purchase.',image:BRAND_IMAGE,noindex:true});}
export default function CheckoutSuccess(){const [params]=useSearchParams();const order=params.get('order');const token=params.get('token');const trackingHref=order&&token?`/track-order?order=${encodeURIComponent(order)}&token=${encodeURIComponent(token)}`:undefined;return <CheckoutResult success recordPending={params.get('record') === 'pending'} cashOnDelivery={params.get('payment') === 'cod'} trackingHref={trackingHref}/>;}
