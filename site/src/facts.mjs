// Fills {{name}} in page and article text from src/data/facts.json, so a price or limit is written once.
import facts from './data/facts.json' with { type: 'json' };
export function fill(text) {
  return String(text).replace(/\{\{(\w+)\}\}/g, (all, k) => {
    if (!(k in facts)) throw new Error(`Unknown fact {{${k}}}: add it to src/data/facts.json`);
    return facts[k];
  });
}
export function remarkFacts() {
  const walk = (node) => {
    if (node.type === 'text' || node.type === 'inlineCode') node.value = fill(node.value);
    if (node.type === 'link' && node.url) node.url = fill(node.url);
    (node.children || []).forEach(walk);
  };
  return (tree) => walk(tree);
}
export default facts;
