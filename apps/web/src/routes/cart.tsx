import type { Route } from './+types/cart';
import { seo } from '@/lib/seo';
import { CartContent } from '@/components/cart/cart-content';
import { BRAND_IMAGE } from '@/constants/brand';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Your Bag | Vedya Organics',description:'Review your Vedya Organics ghee and continue to secure checkout.',image:BRAND_IMAGE,noindex:true});}
export default function CartPage(){return <main><CartContent/></main>;}
