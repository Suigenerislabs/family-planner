import type { Lang } from "./words.ts";

/** Ten easy dinners to begin with, for two adults and a little one. */
export const STARTERS: Record<Lang, [string, string][]> = {
  en: [
    ["Spaghetti bolognese", "500 g mince\n1 pack spaghetti\n2 tins tomatoes\n1 onion\n2 carrots\nCheese"], ["Butter chicken and rice", "600 g chicken breasts\n1 bottle butter chicken sauce\n250 ml cream\nRice\n1 onion"],
    ["Roast chicken and vegetables", "1 whole chicken\n6 potatoes\n4 carrots\n1 butternut\n1 lemon"], ["Braai with salad", "4 chops\n1 pack boerewors\nLettuce\n3 tomatoes\n1 cucumber\nRolls"],
    ["Fish and potato wedges", "500 g hake\n6 potatoes\n1 lemon\nPeas"], ["Chicken stir-fry", "500 g chicken breasts\n1 broccoli\n2 peppers\n2 carrots\n1 pack noodles\nSoy sauce"],
    ["Tacos", "500 g mince\n1 pack wraps\n1 tin beans\n2 tomatoes\n2 avocados\nCheese\nSour cream"], ["Vegetable soup and toast", "1 butternut\n2 carrots\n1 onion\n1 pack stock\n1 bread"],
    ["Cottage pie", "500 g mince\n6 potatoes\n1 onion\n2 carrots\nPeas\nMilk"], ["Omelettes and salad", "6 eggs\nCheese\n1 pack mushrooms\n2 tomatoes\nLettuce"],
  ],
  af: [
    ["Spaghetti bolognaise", "500 g maalvleis\n1 pak spaghetti\n2 blikkies tamaties\n1 ui\n2 wortels\nKaas"], ["Botterhoender en rys", "600 g hoenderborsies\n1 bottel botterhoendersous\n250 ml room\nRys\n1 ui"],
    ["Gebraaide hoender en groente", "1 heel hoender\n6 aartappels\n4 wortels\n1 botterskorsie\n1 suurlemoen"], ["Braai met slaai", "4 tjops\n1 pak boerewors\nBlaarslaai\n3 tamaties\n1 komkommer\nRolletjies"],
    ["Vis en aartappelskywe", "500 g stokvis\n6 aartappels\n1 suurlemoen\nErtjies"], ["Hoenderroerbraai", "500 g hoenderborsies\n1 broccoli\n2 soetrissies\n2 wortels\n1 pak noodles\nSojasous"],
    ["Taco's", "500 g maalvleis\n1 pak wraps\n1 blik boontjies\n2 tamaties\n2 avokado's\nKaas\nSuurroom"], ["Groentesop en roosterbrood", "1 botterskorsie\n2 wortels\n1 ui\n1 pak aftreksel\n1 brood"],
    ["Herderspastei", "500 g maalvleis\n6 aartappels\n1 ui\n2 wortels\nErtjies\nMelk"], ["Omelette en slaai", "6 eiers\nKaas\n1 pak sampioene\n2 tamaties\nBlaarslaai"],
  ],
};
