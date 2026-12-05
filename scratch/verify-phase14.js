// Automated Verification Test Suite for Phase 14: Hospitality Kitchen Orchestration & Enterprise Inventory

// Polyfill browser globals for Node.js test environment
const storageMock = new Map();
global.localStorage = {
  getItem: (key) => storageMock.get(key) || null,
  setItem: (key, val) => storageMock.set(key, String(val)),
  removeItem: (key) => storageMock.delete(key),
  clear: () => storageMock.clear(),
};
global.BroadcastChannel = class {
  constructor(name) { this.name = name; }
  postMessage() {}
  close() {}
};

const { store } = await import('/Users/ahmedadil/Documents/POSlite/js/store.js');
const { getItemStation, getItemCourse } = await import('/Users/ahmedadil/Documents/POSlite/js/components/kitchen.js');
const { renderStationKotHtml } = await import('/Users/ahmedadil/Documents/POSlite/js/utils/printer.js');
const { bus, EVENTS } = await import('/Users/ahmedadil/Documents/POSlite/src/core/events.js');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

async function runTests() {
  console.log('\n🧪 Running Phase 14 Test Suite...\n');

  // Test 1: Raw Ingredient Catalog Verification
  console.log('--- Test 1: Raw Ingredient Catalog & Specifications ---');
  const espresso = store.products.find(p => p.id === 'ing-espresso');
  const wholeMilk = store.products.find(p => p.id === 'ing-whole-milk');
  const oatMilk = store.products.find(p => p.id === 'ing-oat-milk');
  const ecoCup = store.products.find(p => p.id === 'ing-eco-cup');

  assert(!!espresso && espresso.isIngredient && espresso.unit === 'g', 'ing-espresso raw ingredient exists in catalog');
  assert(!!wholeMilk && wholeMilk.isIngredient && wholeMilk.unit === 'ml', 'ing-whole-milk raw ingredient exists in catalog');
  assert(!!oatMilk && oatMilk.isIngredient && oatMilk.unit === 'ml', 'ing-oat-milk raw ingredient exists in catalog');
  assert(!!ecoCup && ecoCup.isIngredient && ecoCup.unit === 'pcs', 'ing-eco-cup raw ingredient exists in catalog');

  // Test 2: Composite Recipe & Food Cost (COGS) Calculations
  console.log('\n--- Test 2: Composite Recipe & Food Cost (COGS) Calculations ---');
  const macchiato = store.products.find(p => p.id === 'prod-10');
  assert(Array.isArray(macchiato.recipe) && macchiato.recipe.length === 4, 'prod-10 Caramel Macchiato has 4-ingredient BOM recipe');

  const baseCogs = store.calculateRecipeCogs(macchiato);
  assert(baseCogs > 1.0 && baseCogs < 3.0, `Base Caramel Macchiato COGS calculated accurately ($${baseCogs})`);

  const extraShotMod = [{ id: 'sh-extra', name: 'Extra Espresso Shot' }];
  const modifiedCogs = store.calculateRecipeCogs(macchiato, extraShotMod);
  assert(modifiedCogs > baseCogs, `COGS increases with Extra Espresso Shot addition ($${modifiedCogs} > $${baseCogs})`);

  const portionsAvailable = store.calculatePortionsAvailable('prod-10');
  assert(typeof portionsAvailable === 'number' && portionsAvailable > 0, `calculatePortionsAvailable returns available servings: ${portionsAvailable} portions`);

  // Test 3: Modifier-Aware BOM Ingredient Depletion on Sale
  console.log('\n--- Test 3: Modifier-Aware BOM Ingredient Depletion ---');
  const initWholeMilk = Number(wholeMilk.stock);
  const initOatMilk = Number(oatMilk.stock);
  const initEspresso = Number(espresso.stock);
  const initEcoCup = Number(ecoCup.stock);

  // Setup cart with 2x Caramel Macchiato, substituted Oat Milk and Extra Shot
  store.clearCart();
  store.setOrderType('DINE_IN');
  store.setCartTable('T-3', 'Table 3');
  store.addItemWithModifiers('prod-10', [
    { id: 'm-oat', name: 'Oat Milk' },
    { id: 'sh-extra', name: 'Extra Espresso Shot' }
  ], 'Extra hot please', 2);

  const cartItem = store.cart.items[0];
  assert(cartItem.course === 'DRINKS', `Cart item auto-assigned course DRINKS (${cartItem.course})`);

  // Change course to DESSERT and verify setCartItemCourse
  store.setCartItemCourse(cartItem.lineId, 'DESSERT');
  assert(store.cart.items[0].course === 'DESSERT', 'setCartItemCourse dynamically reassigned item course to DESSERT');

  // Complete Sale
  const order = await store.completeSale();
  assert(!!order && order.id.startsWith('ORD-'), `Order created successfully: ${order.id}`);
  assert(order.recipeCogs > 0, `Order attached computed recipe COGS: $${order.recipeCogs}`);

  // Inspect depleted stocks:
  // Whole milk should NOT be depleted because Oat milk was substituted!
  const updatedWholeMilk = store.products.find(p => p.id === 'ing-whole-milk');
  const updatedOatMilk = store.products.find(p => p.id === 'ing-oat-milk');
  const updatedEspresso = store.products.find(p => p.id === 'ing-espresso');
  const updatedEcoCup = store.products.find(p => p.id === 'ing-eco-cup');

  assert(Number(updatedWholeMilk.stock) === initWholeMilk, `Whole Milk stock untouched due to Oat Milk substitution (${updatedWholeMilk.stock} == ${initWholeMilk})`);
  assert(Number(updatedOatMilk.stock) === initOatMilk - (240 * 2), `Oat Milk deducted 480ml (${updatedOatMilk.stock} == ${initOatMilk - 480})`);
  // Espresso: 2 drinks * (18g base + 9g extra) = 54g
  assert(Number(updatedEspresso.stock) === initEspresso - 54, `Espresso Beans deducted 54g (18g + 9g) * 2 (${updatedEspresso.stock} == ${initEspresso - 54})`);
  assert(Number(updatedEcoCup.stock) === initEcoCup - 2, `Eco Cups deducted 2 pieces (${updatedEcoCup.stock} == ${initEcoCup - 2})`);

  // Test 4: Hospitality Kitchen Course Sequencing & Firing Engine
  console.log('\n--- Test 4: Course Sequencing & Firing Engine ---');
  assert(order.firedCourses.DRINKS === true && order.firedCourses.STARTER === true, 'Dine-In order fired DRINKS and STARTER courses by default');
  assert(order.firedCourses.MAINS === false, 'Dine-In order held MAINS course by default');
  assert(order.firedCourses.DESSERT === false, 'Dine-In order held DESSERT course by default');

  let courseFiredEmitted = false;
  bus.once(EVENTS.COURSE_FIRED, (ev) => {
    courseFiredEmitted = true;
    assert(ev.course === 'MAINS' && ev.orderId === order.id, `COURSE_FIRED event payload correct (course=${ev.course})`);
  });

  const fireSuccess = store.fireCourse(order.id, 'MAINS');
  assert(fireSuccess === true, 'store.fireCourse successfully fired MAINS');
  assert(order.firedCourses.MAINS === true, 'order.firedCourses.MAINS updated to true');
  assert(!!order.courseFiredAt.MAINS, `order.courseFiredAt recorded timestamp (${order.courseFiredAt.MAINS})`);
  assert(courseFiredEmitted === true, 'bus.emit(EVENTS.COURSE_FIRED) was successfully broadcasted');

  // Test Hold course
  store.holdCourse(order.id, 'MAINS');
  assert(order.firedCourses.MAINS === false, 'store.holdCourse updated order.firedCourses.MAINS to false');

  // Test 5: Station Kitchen Order Ticket (KOT) Formatting by Course
  console.log('\n--- Test 5: Station KOT Chit Course Grouping ---');
  const kotHtml = renderStationKotHtml(order, 'ALL');
  assert(kotHtml.includes('KITCHEN ORDER TICKET') || kotHtml.includes('CHIT'), 'KOT HTML rendered successfully');
  assert(kotHtml.includes('TABLE:') && kotHtml.includes('Table 3'), 'KOT Chit contains table designation');
  assert(kotHtml.includes('FIRED') || kotHtml.includes('HOLD'), 'KOT Chit contains course firing status header tags');

  // Test 6: Low Stock Ingredient Alerts
  console.log('\n--- Test 6: Low Stock Ingredient Alerts ---');
  // Temporarily set pastrami stock below threshold
  const pastrami = store.products.find(p => p.id === 'ing-pastrami');
  const oldPastramiStock = pastrami.stock;
  pastrami.stock = 500; // below 1000g threshold
  const lowIngs = store.getLowStockIngredients();
  assert(lowIngs.some(i => i.id === 'ing-pastrami'), 'getLowStockIngredients detects pastrami below threshold');
  pastrami.stock = oldPastramiStock;

  console.log(`\n===========================================`);
  console.log(`Phase 14 Test Results: ${passed} passed, ${failed} failed`);
  console.log(`===========================================\n`);

  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
