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
  if (value === 'slices') return sliceSize;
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
  base: { classic: 'Klassiek', glutenfree: 'Glutenvrij op aanvraag' },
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
  if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > maxQuantity) return false;
  const existing = state.cart.find(entry => cartKey(entry) === cartKey(line));
  if ((existing?.quantity || 0) + line.quantity > maxQuantity) return false;
  if (existing) existing.quantity += line.quantity;
  else state.cart.push(line);
  return true;
}

const shopProducts = [
    { id: 'keksi', name: 'Keksi', color: '#794531', price: 1800, active: true },
    { id: 'gele-cake', name: 'Gele Cake', color: '#8a551d', price: 1600, active: true },
    { id: 'viadu', name: 'Viadu', color: '#48543a', price: 2200, active: true },
    { id: 'bojo', name: 'Bojo', color: '#8a493b', price: 1900, active: true },
    { id: 'ananascake', name: 'Ananascake', color: '#946034', price: 1950, active: true },
    { id: 'allakondre', name: 'Allakondre-cake', color: '#955761', price: 2250, active: true },
    { id: 'pandanspekkoek', name: 'Pandanspekkoek', color: '#626748', price: 2300, active: true },
    { id: 'pruimencake', name: 'Pruimencake', color: '#714a43', price: 2150, active: true },
    { id: 'kokoscake', name: 'Kokoscake', color: '#927747', price: 1950, imageExtension: 'jpg', active: true },
    { id: 'gembercake', name: 'Gembercake', color: '#995b37', price: 2050, imageExtension: 'jpg', active: true },
    { id: 'karamelcake', name: 'Karamelcake', color: '#9b6039', price: 2200, imageExtension: 'jpg', active: true },
    { id: 'marmercake', name: 'Marmercake', color: '#5d6448', price: 2100, imageExtension: 'jpg', active: true }
  ];

const shopSizes = [{ name: 'Standaard', extra: 0 }, { name: 'Groot', extra: 800 }];
const sliceSize = { name: 'Per 3 plakken', scale: .88, distance: 7.7 };
const maxQuantity = 20;
const slicesPerPack = 3;
const rushPercent = 15;

function orderQuantity(value) {
  const count = Number(value);
  return Number.isFinite(count) ? Math.min(maxQuantity, Math.max(1, Math.trunc(count))) : 1;
}

function packPrice(price) {
  return Math.round(price / 250) * 100;
}

function orderSize(line) {
  if (line.size === 'slices') return sliceSize;
  if (!line.recipe || typeof line.size === 'number') return shopSizes[line.size];
  return customSize(line.size);
}

function lineProduct(line, products = shopProducts) {
  const isCustom = line.id === customCake.id;
  const recipe = isCustom ? cakeRecipe(line.recipe) : null;
  if (isCustom && !recipe) return null;
  if (isCustom && !Object.hasOwn(customCakeSizes, line.size) && line.size !== 'slices' && ![0, 1].includes(line.size)) return null;
  if (!isCustom && ![0, 1, 'slices'].includes(line.size)) return null;
  const product = isCustom
    ? { ...customCake, name: cakeOptions.style[recipe.style] + ' op maat', active: true }
    : products.find(item => item.id === line.id);
  if (!product?.active) return null;
  if (isCustom && products.some(item => productCakeStyles[item.id] === recipe.style && !item.active)) return null;
  return { id: line.id, size: line.size, name: product.name,
    price: line.size === 'slices' ? packPrice(product.price) : product.price + orderSize(line).extra,
    ...(recipe ? { recipe } : {}) };
}

if (typeof module !== 'undefined') module.exports = {
  shopProducts, shopSizes, customCake, productCakeStyles, cakeOptions, cakeDescription,
  lineProduct, orderQuantity, maxQuantity, orderSize, slicesPerPack, rushPercent, cartKey
};
