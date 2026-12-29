// Reads what was typed, and guesses the aisle in English or Afrikaans.
export const CATS = ["fruit", "meat", "dairy", "bakery", "pantry", "frozen", "drinks", "baby", "home", "other"] as const;

const WORDS: Record<string, string> = {
  fruit: "apple apples appel appels banana bananas piesang piesangs orange oranges lemoen lemoene lemon lemons suurlemoen naartjie naartjies grape grapes druiwe berries bessies strawberries aarbeie blueberries mango mangoes avo avos avocado avocados avokado avokados avokadoos pear pears peer pere peach peaches perske perskes watermelon waatlemoen pineapple pynappel tomato tomatoes tamatie tamaties potato potatoes aartappel aartappels onion onions ui uie carrot carrots wortel wortels lettuce slaai blaarslaai spinach spinasie cucumber komkommer pepper peppers soetrissie soetrissies broccoli cauliflower blomkool mushroom mushrooms sampioen sampioene butternut botterskorsie pumpkin pampoen garlic knoffel ginger gemmer beans boontjies cabbage kool corn mielies herbs kruie coriander basil",
  meat: "meat vleis chicken hoender hoenderborsies beef bees mince maalvleis steak steaks biefstuk lamb lam pork vark bacon spek ham boerewors wors sausage sausages biltong droewors fish vis salmon salm hake stokvis tuna polony chops tjops ribs ribbetjies",
  dairy: "milk melk cheese kaas butter botter yoghurt yogurt jogurt cream room suurroom eggs egg eier eiers feta mozzarella cheddar maas amasi margarine margarien",
  bakery: "bread brood rolls rolletjies bun buns wrap wraps croissants rusks beskuit pita bagels muffins cake koek",
  pantry: "rice rys pasta spaghetti macaroni flour meel sugar suiker salt sout oil olie olive vinegar asyn cereal oats hawermout weetbix muesli jam konfyt honey heuning peanut grondboontjiebotter pap maizemeal mieliemeel lentils lensies chickpeas stock aftreksel spice spices speserye sauce sous sojasous botterhoendersous mayo mayonnaise mustard mosterd chutney blatjang nuts neute chocolate sjokolade chips biscuits koekies crackers noodles soup sop gels bars marmite",
  frozen: "frozen bevrore ice ys peas ertjies fries slaptjips",
  drinks: "water juice sap coffee koffie tea tee rooibos coke cola beer bier wine wyn gin tonic soda sparkling cooldrink koeldrank",
  baby: "nappy nappies doek doeke wipes formula purity bibs",
  home: "soap seep shampoo sjampoe toothpaste tandepasta toothbrush tandeborsel toilet toiletpapier tissues snesies paper papier detergent waspoeier washing dishwasher sponge sponges bleach foil foelie bags sakke batteries batterye candles kerse razors deodorant sunscreen sonbrandroom lightbulb bulbs dog hondekos cat katkos",
};
const LOOK = new Map(Object.entries(WORDS).flatMap(([c, w]) => w.split(" ").map((x) => [x, c] as const)));
const STRONG = ["frozen", "baby", "home"];   // "frozen fish" and "baby wipes" follow the stronger word

export function guessCat(name: string, before: { name: string; cat: string }[] = []): string {
  const n = name.toLowerCase(), old = before.find((b) => b.name.toLowerCase() === n);
  if (old) return old.cat;
  if (/\bbaba|\bbaby\b/.test(n)) return "baby";
  const hits = (n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/[a-z]+/g) ?? []).map((w) => LOOK.get(w)).filter((c): c is string => !!c);
  return hits.find((c) => STRONG.includes(c)) ?? hits[hits.length - 1] ?? "other";
}

const UNIT = "x|kg|g|l|ml|pk|packs?|pakkies?|pakke|bags?|sakkies?|sakke|boxes|box|bokse|boks|tins?|blikkies?|blikke|bottles?|bottels?|dozen|dosyn|tbsp|tsp|cups?|koppies?|eetlepels?|teelepels?|pak|pks?|cans?|blik|slices?|snye?|cloves?|huisies?|oz|lbs?";
const LEAD = new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*(${UNIT})?\\s+(?:of\\s+)?(.+)$`, "i");
const TAIL = new RegExp(`^(.+?)\\s+(?:x\\s*(\\d+)|(\\d+(?:[.,]\\d+)?)\\s*(${UNIT}))$`, "i");

/** "2 milk, bread" becomes two items; "1,5 kg mince" stays one. */
export function parseLines(s: string): { name: string; qty: string }[] {
  return s.split(/\n|,(?!\d)/).map((l) => l.trim().replace(/\s+/g, " ")).filter(Boolean).slice(0, 50).map((l) => {
    const a = l.match(LEAD), b = l.match(TAIL);
    const unit = (n: string, u?: string) => (!u || u.toLowerCase() === "x" ? n : `${n} ${u.toLowerCase()}`);
    const [name, qty] = a ? [a[3], unit(a[1], a[2])] : b ? [b[1], b[2] ?? unit(b[3], b[4])] : [l, ""];
    return { name: (name[0].toUpperCase() + name.slice(1)).slice(0, 120), qty: qty.slice(0, 40) };
  });
}
