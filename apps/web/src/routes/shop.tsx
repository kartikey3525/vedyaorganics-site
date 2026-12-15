import type { Route } from './+types/shop';
import { seo } from '@/lib/seo';
import { EVERYDAY_GHEE_COPY } from '@/data/brand-copy';
import { getProducts, EcommerceApiError } from '@/api/ecommerce-api';
import { ProductGrid } from '@/components/product-grid';
import { ShopHero } from '@/components/shop/shop-hero';
import { BRAND_IMAGE } from '@/constants/brand';
export function meta({matches,location}:Route.MetaArgs){return seo({matches,location},{title:'Shop A2 Cow Ghee | Vedya Organics',description:EVERYDAY_GHEE_COPY,image:BRAND_IMAGE,jsonLd:{'@context':'https://schema.org','@type':'CollectionPage',name:'Vedya Organics ghee collection',description:EVERYDAY_GHEE_COPY}});}
export async function loader(){try{return await getProducts({limit:100,exclude_types:'subscription',sort_by:'order',order:'ASC'});}catch(error){if(error instanceof EcommerceApiError && error.status===404) throw new Response('Not found',{status:404});throw error;}}
export default function Shop({loaderData}:Route.ComponentProps){return <main className="shop-page"><ShopHero/><ProductGrid products={loaderData.products} full showHeading={false}/></main>;}
