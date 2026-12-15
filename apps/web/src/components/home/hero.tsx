import { Link } from 'react-router';
import { ArrowDown, ArrowUpRight, Leaf, Sparkles } from 'lucide-react';
import { EVERYDAY_GHEE_COPY } from '@/data/brand-copy';

export function Hero() {
 return <section className="hero"><div className="hero-copy"><div className="hero-top"><span className="eyebrow"><Sparkles size={14}/> A GIFT FROM THE DIVINE</span><span className="italic-note">Parampara, held sacred.</span></div><h1>A sacred gift,<br/><em>an Indian legacy.</em></h1><p className="hero-intro">{EVERYDAY_GHEE_COPY}</p><div className="hero-actions"><Link className="btn" to="/shop">Bring home the legacy <ArrowUpRight size={18}/></Link><a className="hero-story-link" href="#our-story">Our heritage <ArrowDown size={15}/></a></div><div className="hero-highlights"><span><Leaf size={16}/> A2 cow ghee</span><span>Rooted in heritage</span><span>Made for every day</span></div></div><figure className="hero-photo"><video className="hero-video" autoPlay muted loop playsInline preload="auto" src="/hero-video.mp4" aria-hidden="true"/><figcaption className="photo-caption"><span>GHAR KI VIRASAT</span><span>A sacred tradition, passed through generations.</span></figcaption><div className="hero-stamp"><span>A2</span><small>COW GHEE</small><i>A gift of tradition.</i></div></figure></section>;
}
