export type Lang = "en" | "af";
const en = {
  title: "Shopping", left: (n: number) => (n === 1 ? "1 thing to get" : `${n} things to get`), none: "Nothing to get",
  add: "Add milk, 2 bread", addB: "Add", trolley: "In the trolley", clear: "Clear trolley", cleared: "Trolley cleared", undo: "Undo", often: "You often buy",
  empty: "The list is empty. Type below and it shows on both phones.", dup: (n: string) => `${n} is already on the list`, edit: "Change", name: "Item", qty: "How much", aisle: "Aisle",
  save: "Save", remove: "Take off the list", close: "Close", removed: (n: string) => `${n} removed`, offline: "No signal. Your changes are kept here and sent later.", waiting: (n: number) => `${n} waiting to send`,
  trouble: "The list could not be reached. Trying again.", refused: "One change could not be saved.", notFamily: "This planner is private", notFamilyMore: (e: string) => `You are signed in as ${e}, which is not on the family list.`, out: "Sign out", lang: "Afrikaans",
  cats: { fruit: "Fruit and veg", meat: "Meat and fish", dairy: "Dairy and eggs", bakery: "Bakery", pantry: "Pantry", frozen: "Frozen", drinks: "Drinks", baby: "Baby", home: "Household", other: "Other" } as Record<string, string>,
};
const af: typeof en = {
  title: "Inkopies", left: (n) => (n === 1 ? "1 ding om te kry" : `${n} goed om te kry`), none: "Niks om te kry nie",
  add: "Voeg by: melk, 2 brood", addB: "Voeg by", trolley: "In die trollie", clear: "Maak trollie leeg", cleared: "Trollie is leeg", undo: "Ontdoen", often: "Julle koop dikwels",
  empty: "Die lys is leeg. Tik onder, dan wys dit op albei fone.", dup: (n) => `${n} is reeds op die lys`, edit: "Verander", name: "Item", qty: "Hoeveel", aisle: "Rak",
  save: "Stoor", remove: "Haal van die lys af", close: "Maak toe", removed: (n) => `${n} is verwyder`, offline: "Geen sein nie. Jou veranderinge word hier gehou en later gestuur.", waiting: (n) => `${n} wag om te stuur`,
  trouble: "Kon nie die lys bereik nie. Probeer weer.", refused: "Een verandering kon nie gestoor word nie.", notFamily: "Hierdie beplanner is privaat", notFamilyMore: (e) => `Jy is ingeteken as ${e}, wat nie op die gesinslys is nie.`, out: "Teken uit", lang: "English",
  cats: { fruit: "Vrugte en groente", meat: "Vleis en vis", dairy: "Suiwel en eiers", bakery: "Bakkery", pantry: "Spens", frozen: "Bevrore", drinks: "Drinkgoed", baby: "Baba", home: "Huishouding", other: "Ander" },
};
export const words = { en, af };
