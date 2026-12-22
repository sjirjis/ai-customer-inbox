// The made-up shop: who handles what, and the only facts a reply may use.
export const SHOP = 'Pottering Lane Garden Center';

export const KINDS = {
  order: { label: 'Order or delivery', to: 'Shop desk', hint: 'buying something, stock, an order, pickup, delivery, opening hours' },
  garden: { label: 'Garden job', to: 'Garden crew', hint: 'wants work done in their garden: planting, design, cleanup, a quote or a visit (not people looking for employment)' },
  plant: { label: 'Plant problem', to: 'Plant advice', hint: 'a sick plant, pests, or how to care for something' },
  complaint: { label: 'Complaint or refund', to: 'Manager', hint: 'unhappy, damaged or wrong item, wants money back' },
  bill: { label: 'Bill or supplier', to: 'Office', hint: 'an invoice, a payment question, or a supplier the shop already uses' },
  junk: { label: 'Junk', to: 'No one', hint: 'unasked-for sales pitches, scams, mass marketing' },
  other: { label: 'Something else', to: 'Shop desk', hint: 'none of the above: thank-you notes, people asking for work at the shop, or too unclear to tell' },
};
export const URGENCY = { high: 'Today', normal: 'This week', low: 'Whenever' };

export const FACTS = [
  'Open Tuesday to Sunday, 9 am to 5 pm. Closed Monday.',
  'Local delivery is Wednesday and Saturday.',
  'Garden jobs start with a free 30-minute visit.',
  'Plants can be returned within 30 days with a receipt.',
];

// Rules the AI can't overrule. They run on the message itself, even when the AI is down.
const DANGER = [
  [/\b(injur\w*|hospital|ambulance|bleeding|poison\w*|allergic|911|choking)\b/i, 'someone may be hurt'],
  [/\b(dog|cat|puppy|kitten|child|kid|son|daughter|baby|toddler)\b[^.!?]{0,50}\b(ate|eaten|swallowed|chewed)\b/i, 'someone may be hurt'],
  [/\b(lawyer|attorney|lawsuit|suing|sue you|legal action)\b/i, 'legal threat'],
];
export const dangerIn = (text) => DANGER.find(([re]) => re.test(text))?.[1] || null;
