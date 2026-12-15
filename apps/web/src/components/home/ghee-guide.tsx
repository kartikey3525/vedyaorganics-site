import { Plus } from 'lucide-react';
import { GHEE_GUIDE } from '@/data/ghee-guide';
export function GheeGuide() {
 return <section className="ghee-guide section-pad" id="ghee-guide"><div><span className="eyebrow">04 / A LITTLE KNOW-HOW</span><h2>GET TO KNOW<br/>YOUR GHEE.</h2><p>From the first spoon to caring for your jar.<br/>A few good things to know.</p></div><div className="faq-list">{GHEE_GUIDE.map(item=><details key={item.question}><summary>{item.question}<Plus size={18}/></summary><p>{item.answer}</p></details>)}</div></section>;
}
