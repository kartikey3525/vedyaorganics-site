import { useEffect } from 'react';
import { Link } from 'react-router';
import { Check, ArrowUpRight, ShoppingBag } from 'lucide-react';
import { useCart } from '@/hooks/use-ecommerce-cart';
export function CheckoutResult({success}:{success:boolean}){const {isLoading,clear}=useCart();useEffect(()=>{if(success && !isLoading)clear();},[success,isLoading,clear]);return <main className="checkout-result section-pad">{success ? <Check size={44} strokeWidth={1}/> : <ShoppingBag size={44} strokeWidth={1}/>}<span className="eyebrow">VEDYA ORGANICS</span><h1>{success?'A LITTLE GOLD IS ON ITS WAY.':'YOUR BAG IS WAITING.'}</h1><p>{success?'Thank you for your purchase. Your order is confirmed, and your receipt will be sent to the email provided at checkout.':'Checkout was cancelled. Nothing was charged, and your bag is still intact.'}</p><Link className="btn" to={success?'/shop':'/cart'}>{success?'Back to the collection':'Return to your bag'}<ArrowUpRight size={18}/></Link></main>;}
