import type { Route } from './+types/checkout.success';
import { seo } from '@/lib/seo';
import { CheckoutResult } from '@/components/checkout-result';
import { BRAND_IMAGE } from '@/constants/brand';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Thank You | Vedya Organics',description:'Thank you for your Vedya Organics purchase.',image:BRAND_IMAGE,noindex:true});}
export default function CheckoutSuccess(){return <CheckoutResult success/>;}
