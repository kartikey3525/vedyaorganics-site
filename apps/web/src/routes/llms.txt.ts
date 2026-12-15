import { getProducts } from '@/api/ecommerce-api';
import { siteOrigin } from '@/lib/site-origin.server';
import type { Route } from './+types/llms.txt';
export async function loader({request}:Route.LoaderArgs){const origin=siteOrigin(request);const {products}=await getProducts({limit:2000,exclude_types:'subscription'});return new Response(`# Vedya Organics\n\nA2 cow ghee for everyday kitchens.\n\n## Pages\n- [Home](${origin}/): Brand philosophy and ghee care guide\n- [Shop](${origin}/shop): Current ghee collection\n- [Shopping and privacy](${origin}/policies)\n\n## Products\n${products.filter(p=>p.url_handle && !p.seo.noindex).map(p=>`- [${p.title}](${origin}/product/${p.url_handle}): ${p.seo.description}`).join('\n')}\n`,{headers:{'Content-Type':'text/plain; charset=utf-8'}});}
