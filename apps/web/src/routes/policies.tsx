import type { Route } from './+types/policies';
import { seo } from '@/lib/seo';
import { ShoppingPolicies } from '@/components/shopping-policies';
import { BRAND_IMAGE } from '@/constants/brand';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Shopping & Privacy | Vedya Organics',description:'Information about payments, delivery, product care, and privacy when shopping at Vedya Organics.',image:BRAND_IMAGE});}
export default function Policies(){return <ShoppingPolicies/>;}
