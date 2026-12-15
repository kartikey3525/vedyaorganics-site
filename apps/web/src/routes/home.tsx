import type { Route } from './+types/home';
import { seo } from '@/lib/seo';
import { EVERYDAY_GHEE_COPY } from '@/data/brand-copy';
import { getProducts, EcommerceApiError } from '@/api/ecommerce-api';
import { BRAND_IMAGE } from '@/constants/brand';
import { Hero } from '@/components/home/hero';
import { ProductGrid } from '@/components/product-grid';
import { Philosophy } from '@/components/home/philosophy';
import { GheeGuide } from '@/components/home/ghee-guide';
import { GHEE_GUIDE } from '@/data/ghee-guide';
export function meta({matches, location}: Route.MetaArgs) {return seo({matches,location},{title:'Vedya Organics | A2 Cow Ghee, Everyday Gold', description:EVERYDAY_GHEE_COPY,image:BRAND_IMAGE,jsonLd:[{'@context':'https://schema.org','@type':'WebSite',name:'Vedya Organics'},{'@context':'https://schema.org','@type':'Organization',name:'Vedya Organics',description:EVERYDAY_GHEE_COPY},{'@context':'https://schema.org','@type':'FAQPage',mainEntity:GHEE_GUIDE.map(item=>({'@type':'Question',name:item.question,acceptedAnswer:{'@type':'Answer',text:item.answer}}))}]});}
export async function loader(){try {const {products}=await getProducts({limit:4,exclude_types:'subscription',sort_by:'order',order:'ASC'});return {products};}catch(error){if(error instanceof EcommerceApiError && error.status===404) throw new Response('Not found',{status:404});throw error;}}
export default function HomePage({loaderData}:Route.ComponentProps){return <main><Hero/><ProductGrid products={loaderData.products}/><Philosophy/><GheeGuide/></main>;}
