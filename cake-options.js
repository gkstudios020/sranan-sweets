'use strict';

const customCake = {
  id: 'cake-builder',
  name: 'Zelf samengestelde cake',
  price: 2400
};
const customCakeSizes = {
  small: { name: 'Small', extra: -400, scale: .80, distance: 7.25 },
  medium: { name: 'Medium', extra: 0, scale: 1, distance: 7.7 },
  large: { name: 'Groot', extra: 800, scale: 1.22, distance: 8.15 },
  extraLarge: { name: 'Extra groot', extra: 1600, scale: 1.45, distance: 8.7 }
};

function customSize(value) {
  if (value === 1 || value === '1') return customCakeSizes.large;
  if (value === 0 || value === '0') return customCakeSizes.medium;
  return Object.hasOwn(customCakeSizes, value) ? customCakeSizes[value] : customCakeSizes.medium;
}

const productCakeStyles = {
  keksi: 'keksi', 'gele-cake': 'yellow', viadu: 'viadu', bojo: 'bojo', ananascake: 'pineapple',
  allakondre: 'allakondre', pandanspekkoek: 'pandan', pruimencake: 'prune',
  kokoscake: 'coconut', gembercake: 'ginger', karamelcake: 'caramel', marmercake: 'marble'
};

const cakeOptions = {
  base: { classic: 'Klassiek', glutenfree: 'Glutenvrij · concept' },
  style: {
    keksi: 'Keksi', yellow: 'Gele cake', viadu: 'Viadu', bojo: 'Surinaamse bojo', pineapple: 'Ananascake',
    allakondre: 'Allakondre-cake', pandan: 'Pandanspekkoek', prune: 'Pruimencake', coconut: 'Kokoscake',
    ginger: 'Gembercake', caramel: 'Karamelcake', marble: 'Marmercake', brown: 'Bruine cake', rainbow: 'Regenboogcake'
  },
  flavour: { plain: 'Zonder extra smaak', cinnamon: 'Kaneel', rum: 'Rum', both: 'Kaneel en rum' },
  filling: { none: 'Zonder krenten', raisins: 'Krenten' },
  icing: {
    none: 'Zonder glazuur', vanilla: 'Crèmekleurig glazuur', rose: 'Roze glazuur',
    cocoa: 'Chocoladebruin glazuur', lilac: 'Lila glazuur', mint: 'Mintgroen glazuur'
  },
  topping: {
    none: 'Zonder topping', sprinkles: 'Spikkels', nuts: 'Noten', coconut: 'Kokosschaafsel',
    chocolate: 'Chocoladestukjes', banana: 'Bananenchips', cherries: 'Gekonfijte kersen'
  },
  candles: { none: 'Zonder kaarsjes', birthday: 'Verjaardagskaarsjes' }
};

function cakeRecipe(values) {
  const choices = { ...values, candles: values?.candles ?? 'none' };
  const entries = Object.entries(cakeOptions);
  if (!entries.every(([key, options]) => Object.hasOwn(options, choices[key]))) return null;
  return Object.fromEntries(entries.map(([key]) => [key, choices[key]]));
}

function cakeDescription(recipe) {
  const choices = cakeRecipe(recipe);
  return choices ? Object.entries(choices).map(([key, value]) => cakeOptions[key][value]).join(' · ') : '';
}

function cartKey(line) {
  return JSON.stringify([line.id, line.size, line.recipe ? cakeRecipe(line.recipe) : null]);
}

function addCartLine(state, line) {
  const existing = state.cart.find(entry => cartKey(entry) === cartKey(line));
  if ((existing?.quantity || 0) + line.quantity > 20) return false;
  if (existing) existing.quantity += line.quantity;
  else state.cart.push(line);
  return true;
}
