import type { Product } from '@/api/ecommerce-api';
import { GHEE_USAGE_COPY } from '@/data/brand-copy';

export function ProductEducation({isBilona, additionalInfo}: {isBilona: boolean; additionalInfo: Product['additional_info']}) {
	return <div className="detail-notes">
		<details><summary>Ways to enjoy</summary><p>{GHEE_USAGE_COPY} Use a small amount to finish dishes or add flavour while cooking.</p></details>
	{isBilona && <details><summary>How Bilona ghee is made</summary><p>The traditional Bilona method starts by setting milk into curd (dahi). The curd is churned to separate butter (makhan) from buttermilk; the butter is then gently heated until the moisture evaporates and the milk solids separate. The ghee is strained and packed. Methods can vary between makers.</p></details>}
	{isBilona && <details><summary>What is special about the Bilona method?</summary><p>Bilona describes a traditional curd-to-butter preparation route. Its appeal is the craft and characteristic flavour and aroma associated with the preparation. These are culinary qualities; the method is not a proven health treatment or guarantee of greater nutrition.</p></details>}
	<details><summary>What does A2 cow milk mean?</summary><p>A2 refers to a variant of beta-casein, a protein in the source milk. Vedya describes this ghee as made from A2 milk sourced from indigenous desi cows. The A2 label describes the milk source, not a health claim; clarified ghee is mostly milk fat and contains very little of the original milk proteins.</p></details>
	<details><summary>Why choose A2 milk?</summary><p>Choose it if the stated milk source is important to you and you value that connection to Indian dairy traditions. Evidence for special health benefits of A2 milk remains limited, and the A2 designation does not make ghee suitable for people with a milk allergy.</p></details>
	<details><summary>Nutrition, ingredients & storage</summary><p>Ghee is a concentrated, energy-dense milk fat. Enjoy it in moderation as part of a balanced diet. Store tightly closed in a cool, dry place and use a clean, dry spoon. Check the jar label for ingredients, net quantity, batch and best-before details. Contains milk; avoid if you have a milk allergy.</p></details>
	{additionalInfo.map(info=><details key={info.id}><summary>{info.title}</summary><div className="rich-copy" dangerouslySetInnerHTML={{__html:info.description}}/></details>)}
	</div>;
}
