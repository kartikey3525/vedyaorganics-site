import type { Route } from './+types/checkout.cancelled';
import { seo } from '@/lib/seo';
import { CheckoutResult } from '@/components/checkout-result';
import { BRAND_IMAGE } from '@/constants/brand';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Checkout Cancelled | Vedya Organics',description:'Nothing was charged. Your shopping bag is saved.',image:BRAND_IMAGE,noindex:true});}
export default function CheckoutCancelled(){return <CheckoutResult success={false}/>;}
