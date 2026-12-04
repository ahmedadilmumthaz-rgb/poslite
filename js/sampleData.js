// Initial sample data for BoliPOS Lite matching reference UI

export const INITIAL_CATEGORIES = [
  { id: 'cat-all', name: 'All', icon: 'sparkles', badgeColor: 'bg-orange-500 text-white' },
  { id: 'cat-signature', name: 'Signature', icon: 'sun', badgeColor: 'bg-amber-100 text-amber-800' },
  { id: 'cat-croissant', name: 'Croissant', icon: 'croissant', badgeColor: 'bg-orange-100 text-orange-800' },
  { id: 'cat-waffle', name: 'Waffle', icon: 'grid', badgeColor: 'bg-yellow-100 text-yellow-800' },
  { id: 'cat-coffee', name: 'Coffee', icon: 'coffee', badgeColor: 'bg-amber-900 text-white' },
  { id: 'cat-icecream', name: 'Ice Cream', icon: 'ice-cream', badgeColor: 'bg-pink-100 text-pink-800' },
  { id: 'cat-drinks', name: 'Drinks', icon: 'cup-soda', badgeColor: 'bg-blue-100 text-blue-800' },
  { id: 'cat-ingredients', name: 'Raw Ingredients', icon: 'leaf', badgeColor: 'bg-emerald-100 text-emerald-800' }
];

export const INITIAL_PRODUCTS = [
  {
    id: 'prod-1',
    name: 'Almond Brown Sugar Croissant',
    description: 'Sweet croissant with topping almond and brown sugar',
    price: 12.98,
    unit: '3 pcs',
    categoryId: 'cat-croissant',
    prepStation: 'BAKERY',
    isSignature: true,
    dietaryTags: ['HALAL'],
    image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-2',
    name: 'Smoke Tenderloin Slice Croissant',
    description: 'Plain croissant with smoke tenderloin beef sliced and vegetable',
    price: 10.01,
    unit: '2 pcs',
    categoryId: 'cat-croissant',
    prepStation: 'KITCHEN',
    defaultCourse: 'MAINS',
    isSignature: true,
    dietaryTags: ['HALAL'],
    recipe: [
      { ingredientProductId: 'ing-croissant-dough', name: 'Croissant Dough Base', quantity: 1, unit: 'pcs' },
      { ingredientProductId: 'ing-pastrami', name: 'Smoked Pastrami Slices', quantity: 110, unit: 'g' }
    ],
    image: 'https://images.unsplash.com/photo-1530610476181-d83430b64dcd?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-3',
    name: 'Berry Whipped Cream Croissant',
    description: 'Sweet croissant with strawberries inside with cream',
    price: 8.98,
    unit: '3 pcs',
    categoryId: 'cat-croissant',
    prepStation: 'BAKERY',
    isSignature: true,
    dietaryTags: ['VEGAN', 'HALAL', 'NUT_FREE'],
    image: 'https://images.unsplash.com/photo-1623334044303-241021148842?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-4',
    name: 'Choco Slice with Chocolate Topping',
    description: 'Sweet croissant with topping almond and brown sugar',
    price: 12.98,
    unit: '3 pcs',
    categoryId: 'cat-croissant',
    prepStation: 'BAKERY',
    isSignature: true,
    dietaryTags: ['HALAL'],
    image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-5',
    name: 'Sweet Granulated Sugar Croissant',
    description: 'Crispy baked butter croissant sprinkled with sugar granules',
    price: 9.50,
    unit: '3 pcs',
    categoryId: 'cat-croissant',
    prepStation: 'BAKERY',
    isSignature: false,
    dietaryTags: ['VEGAN', 'HALAL', 'NUT_FREE'],
    image: 'https://images.unsplash.com/photo-1549903072-7e6e0bedb7fb?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-6',
    name: 'Mixed Croissant',
    description: 'Assorted box of classic, berry, chocolate and savory croissants',
    price: 11.25,
    unit: '4 pcs',
    categoryId: 'cat-croissant',
    prepStation: 'BAKERY',
    isSignature: true,
    dietaryTags: ['HALAL'],
    image: 'https://images.unsplash.com/photo-1608198093002-ad4e005484ec?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-7',
    name: 'Basic Croissant La Ta Bhore',
    description: 'Traditional French golden butter flaky croissant',
    price: 5.58,
    unit: '2 pcs',
    categoryId: 'cat-croissant',
    prepStation: 'BAKERY',
    isSignature: false,
    dietaryTags: ['HALAL', 'NUT_FREE'],
    image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-8',
    name: 'Reddish Color Croissant',
    description: 'Special red velvet raspberry swirl filled croissant',
    price: 7.25,
    unit: '3 pcs',
    categoryId: 'cat-croissant',
    prepStation: 'BAKERY',
    isSignature: true,
    dietaryTags: ['HALAL'],
    image: 'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-9',
    name: 'Belgian Chocolate Waffle',
    description: 'Warm crispy waffle topped with melted dark Belgian chocolate',
    price: 9.99,
    unit: '1 pc',
    categoryId: 'cat-waffle',
    prepStation: 'KITCHEN',
    defaultCourse: 'DESSERT',
    isSignature: false,
    dietaryTags: ['VEGAN', 'HALAL'],
    recipe: [
      { ingredientProductId: 'ing-waffle-batter', name: 'Belgian Waffle Batter Mix', quantity: 180, unit: 'g' }
    ],
    image: 'https://images.unsplash.com/photo-1562376552-0d160a2f238d?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-10',
    name: 'Caramel Macchiato',
    description: 'Rich espresso with steamed milk and vanilla syrup caramel drizzle',
    price: 5.50,
    unit: '1 cup',
    categoryId: 'cat-coffee',
    prepStation: 'BARISTA',
    defaultCourse: 'DRINKS',
    isSignature: true,
    dietaryTags: ['GF', 'HALAL', 'NUT_FREE'],
    recipe: [
      { ingredientProductId: 'ing-espresso', name: 'Single Origin Espresso Beans', quantity: 18, unit: 'g' },
      { ingredientProductId: 'ing-whole-milk', name: 'Fresh Whole Milk', quantity: 240, unit: 'ml' },
      { ingredientProductId: 'ing-caramel-sauce', name: 'Salted Caramel Drizzle', quantity: 25, unit: 'ml' },
      { ingredientProductId: 'ing-eco-cup', name: '12oz Recyclable Cup & Lid', quantity: 1, unit: 'pcs' }
    ],
    image: 'https://images.unsplash.com/photo-1485808191679-5f86510681a2?auto=format&fit=crop&w=600&q=80',
    active: true,
    modifierGroupIds: ['group-milk', 'group-syrup', 'group-shots', 'group-prep']
  },
  {
    id: 'prod-11',
    name: 'Iced Vanilla Latte',
    description: 'Smooth espresso over ice milk with French vanilla flavor',
    price: 4.80,
    unit: '1 cup',
    categoryId: 'cat-coffee',
    prepStation: 'BARISTA',
    defaultCourse: 'DRINKS',
    isSignature: false,
    dietaryTags: ['GF', 'HALAL', 'NUT_FREE'],
    recipe: [
      { ingredientProductId: 'ing-espresso', name: 'Single Origin Espresso Beans', quantity: 18, unit: 'g' },
      { ingredientProductId: 'ing-whole-milk', name: 'Fresh Whole Milk', quantity: 220, unit: 'ml' },
      { ingredientProductId: 'ing-vanilla-syrup', name: 'Madagascar Vanilla Syrup', quantity: 30, unit: 'ml' },
      { ingredientProductId: 'ing-eco-cup', name: '12oz Recyclable Cup & Lid', quantity: 1, unit: 'pcs' }
    ],
    image: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=600&q=80',
    active: true,
    modifierGroupIds: ['group-milk', 'group-syrup', 'group-shots', 'group-prep']
  },
  {
    id: 'prod-12',
    name: 'Matcha Gelato Scoop',
    description: 'Authentic Uji matcha green tea artisan gelato scoop',
    price: 6.20,
    unit: '2 scoops',
    categoryId: 'cat-icecream',
    prepStation: 'BARISTA',
    isSignature: true,
    dietaryTags: ['GF', 'HALAL', 'NUT_FREE'],
    image: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-13',
    name: 'Bottled Mineral Water',
    description: 'Chilled 500ml bottled water — packaged, tracked at the register',
    price: 1.25,
    unit: '1 bottle',
    categoryId: 'cat-drinks',
    prepStation: 'BARISTA',
    isSignature: false,
    trackStock: true,
    stock: 24,
    lowStockThreshold: 6,
    dietaryTags: ['VEGAN', 'GF', 'HALAL', 'NUT_FREE'],
    image: 'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-14',
    name: 'Iced Tea Can',
    description: 'Packaged 330ml canned iced tea — tracked at the register',
    price: 2.10,
    unit: '1 can',
    categoryId: 'cat-drinks',
    prepStation: 'BARISTA',
    isSignature: false,
    trackStock: true,
    stock: 9,
    lowStockThreshold: 5,
    dietaryTags: ['VEGAN', 'GF', 'HALAL', 'NUT_FREE'],
    image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-15',
    name: 'Organic Colombian Supremo Coffee Beans',
    description: 'Whole bean medium roast with notes of cocoa, almond and citrus. Sold by weight.',
    price: 28.00,
    unit: 'kg',
    isWeighted: true,
    tarePresets: [
      { name: 'Paper Bag', tareKg: 0.015 },
      { name: 'Small Tin', tareKg: 0.080 },
      { name: 'Large Canister', tareKg: 0.150 }
    ],
    categoryId: 'cat-coffee',
    prepStation: 'BARISTA',
    dietaryTags: ['VEGAN', 'GF', 'HALAL', 'NUT_FREE'],
    barcode: '020001500000',
    image: 'https://images.unsplash.com/photo-1587734195503-904fca47e0e9?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-16',
    name: 'Artisan Smoked Pastrami (Deli)',
    description: 'Hand-sliced peppercorn cured beef pastrami. Sold by deli weight.',
    price: 34.50,
    unit: 'kg',
    isWeighted: true,
    tarePresets: [
      { name: 'Wax Paper Sheet', tareKg: 0.005 },
      { name: 'Deli Plastic Tub', tareKg: 0.025 },
      { name: 'Platter Tray', tareKg: 0.060 }
    ],
    categoryId: 'cat-signature',
    prepStation: 'KITCHEN',
    dietaryTags: ['HALAL', 'GF'],
    barcode: '020001600000',
    image: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'prod-17',
    name: 'San Francisco Sourdough Loaf (Weight)',
    description: 'Crispy crust natural starter sourdough baked daily. Priced per kg.',
    price: 9.80,
    unit: 'kg',
    isWeighted: true,
    tarePresets: [
      { name: 'Bakery Paper Sack', tareKg: 0.010 },
      { name: 'Bread Basket', tareKg: 0.090 }
    ],
    categoryId: 'cat-croissant',
    prepStation: 'BAKERY',
    dietaryTags: ['VEGAN', 'HALAL', 'NUT_FREE'],
    barcode: '020001700000',
    image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  // Phase 14: Enterprise BOM Raw Ingredients
  {
    id: 'ing-espresso',
    name: 'Single Origin Espresso Beans',
    description: 'Raw whole bean espresso for grinding and extraction (measured in grams)',
    price: 0.035,
    costPerUnit: 0.035,
    unit: 'g',
    categoryId: 'cat-ingredients',
    prepStation: 'BARISTA',
    isIngredient: true,
    trackStock: true,
    stock: 5000,
    lowStockThreshold: 1000,
    image: 'https://images.unsplash.com/photo-1587734195503-904fca47e0e9?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'ing-whole-milk',
    name: 'Fresh Whole Milk',
    description: 'High-fat steaming milk for barista lattes and cappuccinos (measured in ml)',
    price: 0.002,
    costPerUnit: 0.002,
    unit: 'ml',
    categoryId: 'cat-ingredients',
    prepStation: 'BARISTA',
    isIngredient: true,
    trackStock: true,
    stock: 20000,
    lowStockThreshold: 4000,
    image: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'ing-oat-milk',
    name: 'Barista Oat Milk',
    description: 'Plant-based microfoam oat milk for dairy-free beverage builds (measured in ml)',
    price: 0.004,
    costPerUnit: 0.004,
    unit: 'ml',
    categoryId: 'cat-ingredients',
    prepStation: 'BARISTA',
    isIngredient: true,
    trackStock: true,
    stock: 12000,
    lowStockThreshold: 3000,
    image: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'ing-vanilla-syrup',
    name: 'Madagascar Vanilla Syrup',
    description: 'Natural infused flavoring syrup for specialty cafe drinks (measured in ml)',
    price: 0.012,
    costPerUnit: 0.012,
    unit: 'ml',
    categoryId: 'cat-ingredients',
    prepStation: 'BARISTA',
    isIngredient: true,
    trackStock: true,
    stock: 3000,
    lowStockThreshold: 600,
    image: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'ing-caramel-sauce',
    name: 'Salted Caramel Drizzle',
    description: 'Rich buttery caramel sauce for macchiatos and waffle toppings (measured in ml)',
    price: 0.015,
    costPerUnit: 0.015,
    unit: 'ml',
    categoryId: 'cat-ingredients',
    prepStation: 'BARISTA',
    isIngredient: true,
    trackStock: true,
    stock: 2500,
    lowStockThreshold: 500,
    image: 'https://images.unsplash.com/photo-1579954115545-a95591f28bfc?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'ing-eco-cup',
    name: '12oz Recyclable Hot Paper Cup & Lid',
    description: 'Compostable insulated takeaway cup with sip lid (measured per piece)',
    price: 0.15,
    costPerUnit: 0.15,
    unit: 'pcs',
    categoryId: 'cat-ingredients',
    prepStation: 'BARISTA',
    isIngredient: true,
    trackStock: true,
    stock: 350,
    lowStockThreshold: 50,
    image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'ing-pastrami',
    name: 'Smoked Beef Pastrami Slices',
    description: 'Pepper cured beef brisket slices for savory deli croissants (measured in grams)',
    price: 0.038,
    costPerUnit: 0.038,
    unit: 'g',
    categoryId: 'cat-ingredients',
    prepStation: 'KITCHEN',
    isIngredient: true,
    trackStock: true,
    stock: 4500,
    lowStockThreshold: 1000,
    image: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'ing-croissant-dough',
    name: 'Golden Butter Croissant Dough Base',
    description: 'Proofed raw laminated French butter croissant dough pieces (measured per piece)',
    price: 0.85,
    costPerUnit: 0.85,
    unit: 'pcs',
    categoryId: 'cat-ingredients',
    prepStation: 'BAKERY',
    isIngredient: true,
    trackStock: true,
    stock: 80,
    lowStockThreshold: 20,
    image: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=600&q=80',
    active: true
  },
  {
    id: 'ing-waffle-batter',
    name: 'Belgian Waffle Batter Mix',
    description: 'Fresh prepared pearl sugar waffle batter for iron press (measured in grams)',
    price: 0.008,
    costPerUnit: 0.008,
    unit: 'g',
    categoryId: 'cat-ingredients',
    prepStation: 'KITCHEN',
    isIngredient: true,
    trackStock: true,
    stock: 6000,
    lowStockThreshold: 1200,
    image: 'https://images.unsplash.com/photo-1562376552-0d160a2f238d?auto=format&fit=crop&w=600&q=80',
    active: true
  }
];

export const LOYALTY_TIERS = {
  BRONZE: { id: 'BRONZE', name: 'Bronze', minPoints: 0, multiplier: 1.0, badge: '🥉 Bronze', color: 'bg-amber-100 text-amber-800 border-amber-300' },
  SILVER: { id: 'SILVER', name: 'Silver', minPoints: 500, multiplier: 1.25, badge: '🥈 Silver', color: 'bg-slate-200 text-slate-800 border-slate-300' },
  GOLD: { id: 'GOLD', name: 'Gold', minPoints: 1500, multiplier: 1.5, badge: '🥇 Gold', color: 'bg-yellow-100 text-yellow-800 border-yellow-300' },
  PLATINUM: { id: 'PLATINUM', name: 'Platinum', minPoints: 3000, multiplier: 2.0, badge: '💎 Platinum', color: 'bg-purple-100 text-purple-800 border-purple-300' },
};

export const INITIAL_CUSTOMERS = [
  { id: 'cust-1', name: 'Walk-in Customer', phone: '-', email: '-', address: '', loyaltyPts: 0, lifetimePoints: 0, loyaltyTier: 'BRONZE' },
  { id: 'cust-2', name: 'Takeaway Order', phone: '-', email: '-', address: '', loyaltyPts: 0, lifetimePoints: 0, loyaltyTier: 'BRONZE' },
  { id: 'cust-3', name: 'Sarah Jenkins (VIP)', phone: '+1 555-0192', email: 'sarah@example.com', address: '12 Marina Road', creditLimit: 800, loyaltyPts: 1620, lifetimePoints: 1850, loyaltyTier: 'GOLD' },
  { id: 'cust-4', name: 'Marcus Vance', phone: '+1 555-0834', email: 'marcus@peakventures.co', address: '45 Kensington Way', creditLimit: 1200, loyaltyPts: 3450, lifetimePoints: 3820, loyaltyTier: 'PLATINUM' },
  { id: 'cust-5', name: 'Elena Rostova', phone: '+1 555-0419', email: 'elena.r@artisan.io', address: '88 Harbour Square', creditLimit: 500, loyaltyPts: 640, lifetimePoints: 720, loyaltyTier: 'SILVER' }
];

export const MODIFIER_GROUPS = [
  {
    id: 'group-milk',
    name: 'Milk Choice',
    type: 'single',
    required: true,
    minSelections: 1,
    maxSelections: 1,
    options: [
      { id: 'm-whole', name: 'Whole Milk', price: 0, defaultSelected: true },
      { 
        id: 'm-oat', 
        name: 'Oat Milk', 
        price: 0.75,
        substitutions: [
          { replaceIngredientId: 'ing-whole-milk', withIngredientId: 'ing-oat-milk', quantity: 240, unit: 'ml' }
        ]
      },
      { 
        id: 'm-almond', 
        name: 'Almond Milk', 
        price: 0.75,
        substitutions: [
          { replaceIngredientId: 'ing-whole-milk', withIngredientId: 'ing-oat-milk', quantity: 240, unit: 'ml' }
        ]
      },
      { id: 'm-skim', name: 'Skim Milk', price: 0 }
    ]
  },
  {
    id: 'group-syrup',
    name: 'Syrup Flavor',
    type: 'multiple',
    required: false,
    minSelections: 0,
    maxSelections: 3,
    options: [
      { 
        id: 's-vanilla', 
        name: 'Vanilla Syrup', 
        price: 0.50,
        additions: [
          { ingredientProductId: 'ing-vanilla-syrup', quantity: 20, unit: 'ml' }
        ]
      },
      { 
        id: 's-caramel', 
        name: 'Caramel Syrup', 
        price: 0.50,
        additions: [
          { ingredientProductId: 'ing-caramel-sauce', quantity: 20, unit: 'ml' }
        ]
      },
      { id: 's-hazelnut', name: 'Hazelnut Syrup', price: 0.50 }
    ]
  },
  {
    id: 'group-shots',
    name: 'Espresso Shots',
    type: 'single',
    required: true,
    minSelections: 1,
    maxSelections: 2,
    options: [
      { id: 'sh-standard', name: 'Standard Shot', price: 0, defaultSelected: true },
      { 
        id: 'sh-extra', 
        name: 'Extra Espresso Shot', 
        price: 1.25,
        additions: [
          { ingredientProductId: 'ing-espresso', quantity: 9, unit: 'g' }
        ]
      },
      { id: 'sh-decaf', name: 'Decaf Beans', price: 0 }
    ]
  },
  {
    id: 'group-prep',
    name: 'Preparation Notes',
    type: 'multiple',
    required: false,
    minSelections: 0,
    maxSelections: 4,
    options: [
      { id: 'p-extra-hot', name: 'Extra Hot', price: 0 },
      { id: 'p-less-ice', name: 'Less Ice', price: 0 },
      { id: 'p-no-whip', name: 'No Whipped Cream', price: 0 },
      { id: 'p-warm', name: 'Warmed / Toasted', price: 0 }
    ]
  }
];

export const INITIAL_OUTLETS = [
  { id: 'outlet-1', name: '☕ BoliFlow Main Espresso Bar', code: 'BF-01', address: '742 Evergreen Terr, Downtown', status: 'ACTIVE', bankAccountName: 'BoliFlow Bank', bankAccountNumber: '1234 5678 9012' },
  { id: 'outlet-2', name: '🏬 BoliFlow Roastery & Warehouse', code: 'BF-02', address: '12 Industrial Blvd, Harbor District', status: 'ACTIVE', bankAccountName: 'BoliFlow Bank', bankAccountNumber: '9876 5432 1098' },
  { id: 'outlet-3', name: '🏖️ BoliFlow Beachfront Kiosk', code: 'BF-03', address: '88 Ocean View Ave, Promenade', status: 'ACTIVE', bankAccountName: 'BoliFlow Bank', bankAccountNumber: '5544 3322 1100' }
];

export const INITIAL_SETTINGS = {
  shopName: 'BoliFlow Café & Takeout',
  shopAddress: '742 Evergreen Terrace, Downtown',
  shopPhone: '+1 (555) 019-2834',
  denominations: [
    { id: 'denom-100', label: '100', value: 100, type: 'Note', enabled: true },
    { id: 'denom-50', label: '50', value: 50, type: 'Note', enabled: true },
    { id: 'denom-20', label: '20', value: 20, type: 'Note', enabled: true },
    { id: 'denom-10', label: '10', value: 10, type: 'Note', enabled: true },
    { id: 'denom-5', label: '5', value: 5, type: 'Note', enabled: true },
    { id: 'denom-2', label: '2', value: 2, type: 'Note', enabled: true },
    { id: 'denom-1', label: '1', value: 1, type: 'Note', enabled: true },
    { id: 'denom-050', label: '0.50', value: 0.5, type: 'Coin', enabled: true },
    { id: 'denom-025', label: '0.25', value: 0.25, type: 'Coin', enabled: true },
    { id: 'denom-010', label: '0.10', value: 0.10, type: 'Coin', enabled: true },
    { id: 'denom-005', label: '0.05', value: 0.05, type: 'Coin', enabled: true },
    { id: 'denom-001', label: '0.01', value: 0.01, type: 'Coin', enabled: true },
  ],
  taxRate: 6, // 6% GST/Tax
  taxEnabled: true, // Tax applied to orders
  taxLabel: 'GST', // Custom Tax Label (e.g. GST, VAT, Tax)
  tinNumber: '', // Business Taxpayer Identification Number
  serviceChargeEnabled: false, // Service charge off by default
  serviceChargeRate: 10, // 10% service charge when enabled
  deliveryFee: 3.00, // Standard delivery dispatch fee
  currencySymbol: '$',
  fxEnabled: true,
  primaryCurrencyCode: 'USD',
  primaryCurrencySymbol: '$',
  secondaryCurrencyCode: 'EUR',
  secondaryCurrencySymbol: '€',
  secondaryCurrencyRate: 1.08, // 1 EUR = 1.08 USD (or customizable e.g. 1 USD = 15.42 MVR)
  counterName: 'Express Register 01',
  receiptHeader: 'Welcome to BoliFlow Cafe & Takeout',
  receiptFooter: 'Powered by BoliFlow with ♥',
  counterStatus: 'OPEN',
  activeOutletId: 'outlet-1',
  userRole: 'MANAGER',
  subscriptionTier: 'Free BoliFlow SaaS (1 Outlet)',
  autoPrintKOT: true,
  paymentMethods: {
    cash: true,
    card: true,
    qr: true,
    bankTransfer: true,
    account: true,
  },
  globalCreditLimit: 500,
  loyaltyEnabled: true,
  loyaltyEarnRate: 1, // 1 pt per $1
  loyaltyRedeemRate: 20, // 20 pts = $1
  happyHourEnabled: false,
  happyHourDiscount: 15, // 15% off during happy hour
  happyHourStart: '16:00',
  happyHourEnd: '18:00',
  promoCodes: [
    { code: 'WELCOME10', type: 'percent', value: 10 },
    { code: 'SAVE5', type: 'fixed', value: 5 },
    { code: 'VIP20', type: 'percent', value: 20 },
  ],
};

export const INITIAL_TENANTS = [
  {
    id: 'tenant-1',
    name: 'BoliFlow Cafe & Takeout',
    domain: 'boliflow-cafe.app',
    plan: 'Free BoliFlow Plan',
    mrr: 0,
    status: 'ACTIVE',
    outletsCount: 1,
    contactEmail: 'hello@boliflow-cafe.com',
    createdAt: '2025-01-15'
  },
  {
    id: 'tenant-2',
    name: 'Urban Bean Roasters',
    domain: 'urbanbean.app',
    plan: 'Free BoliFlow Plan',
    mrr: 0,
    status: 'ACTIVE',
    outletsCount: 1,
    contactEmail: 'hello@urbanbean.com',
    createdAt: '2024-11-02'
  },
  {
    id: 'tenant-3',
    name: 'Artisan Bakery & Pastry',
    domain: 'artisanbakery.app',
    plan: 'Free BoliFlow Plan',
    mrr: 0,
    status: 'ACTIVE',
    outletsCount: 1,
    contactEmail: 'hello@artisanbakery.com',
    createdAt: '2026-02-01'
  },
  {
    id: 'tenant-4',
    name: 'Matcha Lounge & Boba Bar',
    domain: 'matchalounge.app',
    plan: 'Free BoliFlow Plan',
    mrr: 0,
    status: 'SUSPENDED',
    outletsCount: 1,
    contactEmail: 'billing@matchalounge.com',
    createdAt: '2025-06-20'
  }
];

export const INITIAL_SUPPLIERS = [
  {
    id: 'supp-1',
    name: '☕ Highlands Coffee Roasters Ltd',
    contactPerson: 'David Miller',
    phone: '+1 (555) 234-5678',
    email: 'orders@highlandscoffee.example.com',
    address: '100 Industrial Parkway, Seattle, WA',
    notes: 'Premium single-origin and espresso blend supplier. Net 30 terms.'
  },
  {
    id: 'supp-2',
    name: '🥛 Valley Organic Dairy Farm',
    contactPerson: 'Sarah Jenkins',
    phone: '+1 (555) 345-6789',
    email: 'supply@valleydairy.example.com',
    address: '42 Meadowbrook Road, Portland, OR',
    notes: 'Fresh dairy, oat milk, and almond milk supplier. Weekly delivery on Mondays.'
  },
  {
    id: 'supp-3',
    name: '🥐 Golden Harvest Bakery Supplies',
    contactPerson: 'Marcus Chen',
    phone: '+1 (555) 456-7890',
    email: 'sales@goldenharvest.example.com',
    address: '77 Commerce Blvd, Suite 200, San Jose, CA',
    notes: 'Pastry bases, organic flours, matcha powder, and gourmet syrups.'
  }
];

export const INITIAL_PURCHASE_ORDERS = [
  {
    id: 'po-1',
    poNumber: 'PO-1001',
    supplierId: 'supp-1',
    outletId: 'outlet-1',
    orderDate: '2026-10-25T08:00:00Z',
    expectedDate: '2026-10-28T12:00:00Z',
    receivedDate: '2026-10-28T10:30:00Z',
    status: 'RECEIVED',
    subtotal: 350.00,
    tax: 0,
    total: 350.00,
    notes: 'Monthly espresso bean wholesale batch',
    items: [
      {
        id: 'poi-1',
        productId: 'prod-espresso',
        quantityOrdered: 25,
        quantityReceived: 25,
        unitCost: 14.00,
        lineTotal: 350.00
      }
    ]
  },
  {
    id: 'po-2',
    poNumber: 'PO-1002',
    supplierId: 'supp-2',
    outletId: 'outlet-1',
    orderDate: '2026-10-30T09:00:00Z',
    expectedDate: '2026-11-03T10:00:00Z',
    receivedDate: null,
    status: 'ORDERED',
    subtotal: 180.00,
    tax: 0,
    total: 180.00,
    notes: 'Organic milk & plant-based carton restock',
    items: [
      {
        id: 'poi-2',
        productId: 'prod-latte',
        quantityOrdered: 40,
        quantityReceived: 0,
        unitCost: 4.50,
        lineTotal: 180.00
      }
    ]
  }
];

export const INITIAL_STOCK_TRANSFERS = [
  {
    id: 'tr-1001',
    transferNumber: 'TR-1001',
    sourceOutletId: 'outlet-2',
    targetOutletId: 'outlet-1',
    status: 'RECEIVED',
    dispatchedDate: '2026-10-29T10:00:00Z',
    receivedDate: '2026-10-29T14:30:00Z',
    notes: 'Weekly fresh roast bean delivery to Downtown',
    items: [
      {
        id: 'tri-1',
        productId: 'prod-espresso',
        quantity: 15
      }
    ]
  },
  {
    id: 'tr-1002',
    transferNumber: 'TR-1002',
    sourceOutletId: 'outlet-2',
    targetOutletId: 'outlet-3',
    status: 'DISPATCHED',
    dispatchedDate: '2026-11-01T08:30:00Z',
    receivedDate: null,
    notes: 'Bakery & takeaway stock dispatch for weekend crowd',
    items: [
      {
        id: 'tri-2',
        productId: 'prod-croissant',
        quantity: 30
      }
    ]
  }
];

export const INITIAL_GIFT_CARDS = [
  {
    id: 'gc-101',
    cardNumber: 'GC-8492-4912',
    pin: '1234',
    initialBalance: 50.00,
    currentBalance: 50.00,
    status: 'ACTIVE',
    recipientName: 'Sarah Jenkins',
    recipientEmail: 'sarah.j@example.com',
    expiryDate: '2027-12-31T23:59:59Z',
    createdAt: '2026-10-15T09:00:00Z',
    transactions: [
      {
        id: 'gct-1',
        type: 'ISSUE',
        amount: 50.00,
        balanceAfter: 50.00,
        notes: 'Birthday Gift Card',
        createdAt: '2026-10-15T09:00:00Z'
      }
    ]
  },
  {
    id: 'gc-102',
    cardNumber: 'GC-3109-1244',
    pin: '5678',
    initialBalance: 25.00,
    currentBalance: 15.50,
    status: 'ACTIVE',
    recipientName: 'David Miller',
    recipientEmail: 'david.m@example.com',
    expiryDate: '2027-06-30T23:59:59Z',
    createdAt: '2026-10-20T14:30:00Z',
    transactions: [
      {
        id: 'gct-2',
        type: 'ISSUE',
        amount: 25.00,
        balanceAfter: 25.00,
        notes: 'Coffee voucher',
        createdAt: '2026-10-20T14:30:00Z'
      },
      {
        id: 'gct-3',
        type: 'REDEEM',
        amount: 9.50,
        balanceAfter: 15.50,
        orderId: 'ORD-9421',
        notes: 'Partial checkout redemption',
        createdAt: '2026-10-28T11:15:00Z'
      }
    ]
  }
];

export const INITIAL_WAITLIST = [
  {
    id: 'wl-1',
    guestName: 'The Johnson Party',
    partySize: 4,
    phone: '+1 (555) 234-5678',
    sectionPreference: 'Indoor Main',
    notes: 'Needs 1 high chair',
    status: 'WAITING',
    joinedAt: new Date(Date.now() - 12 * 60000).toISOString(),
  },
  {
    id: 'wl-2',
    guestName: 'Elena Rostova',
    partySize: 2,
    phone: '+1 (555) 876-5432',
    sectionPreference: 'Patio Terrace',
    notes: 'Window or outdoor seat preferred',
    status: 'NOTIFIED',
    joinedAt: new Date(Date.now() - 18 * 60000).toISOString(),
  }
];

export const INITIAL_DRIVERS = [
  { id: 'drv-1', name: 'Alex Rivera (Bike Courier)', phone: '+1 (555) 014-4921', vehicle: 'E-Bike #04', status: 'AVAILABLE' },
  { id: 'drv-2', name: 'Marcus Chen (Scooter)', phone: '+1 (555) 018-8312', vehicle: 'Vespa 125cc', status: 'AVAILABLE' },
  { id: 'drv-3', name: 'Elena Rostova (Car)', phone: '+1 (555) 019-9482', vehicle: 'Toyota Prius', status: 'AVAILABLE' },
];

export const INITIAL_SAMPLE_ORDERS = [
  {
    id: 'ORD-9821',
    timestamp: new Date(Date.now() - 35 * 60000).toISOString(),
    outletId: 'outlet-1',
    orderType: 'DELIVERY',
    deliveryAddress: '420 King Street, Apt 5B, West End',
    deliveryNotes: 'Buzzer 052, leave with concierge if no answer',
    deliveryFee: 3.50,
    deliveryStatus: 'PENDING_DISPATCH',
    driverId: null,
    driverName: null,
    customerName: 'Marcus Sterling',
    customerId: 'cust-3',
    customerPhone: '+1 (555) 019-2844',
    items: [
      { productId: 'prod-10', name: 'Caramel Macchiato', qty: 2, price: 5.50, total: 11.00, modifiers: [{ id: 'm-oat', name: 'Oat Milk', price: 0.75 }], prepNotes: 'Extra hot please' },
      { productId: 'prod-1', name: 'Almond Brown Sugar Croissant', qty: 2, price: 12.98, total: 25.96, modifiers: [] }
    ],
    subtotal: 36.96,
    discount: 0,
    tax: 2.22,
    serviceCharge: 0,
    tip: 3.00,
    total: 45.68,
    paymentMethod: 'card',
    status: 'READY'
  },
  {
    id: 'ORD-9820',
    timestamp: new Date(Date.now() - 75 * 60000).toISOString(),
    outletId: 'outlet-1',
    orderType: 'DELIVERY',
    deliveryAddress: '15 Ocean Boulevard, Suite 302',
    deliveryNotes: 'Call upon arrival at security gate',
    deliveryFee: 4.00,
    deliveryStatus: 'OUT_FOR_DELIVERY',
    driverId: 'drv-1',
    driverName: 'Alex Rivera (Bike Courier)',
    dispatchedAt: new Date(Date.now() - 20 * 60000).toISOString(),
    customerName: 'Sarah Jenkins (VIP)',
    customerId: 'cust-3',
    customerPhone: '+1 555-0192',
    items: [
      { productId: 'prod-11', name: 'Iced Vanilla Latte', qty: 1, price: 4.80, total: 4.80, modifiers: [] },
      { productId: 'prod-3', name: 'Berry Whipped Cream Croissant', qty: 1, price: 8.98, total: 8.98, modifiers: [] }
    ],
    subtotal: 13.78,
    discount: 0,
    tax: 0.83,
    serviceCharge: 0,
    tip: 2.00,
    total: 20.61,
    paymentMethod: 'cash',
    status: 'READY'
  },
  {
    id: 'ORD-9819',
    timestamp: new Date(Date.now() - 110 * 60000).toISOString(),
    outletId: 'outlet-2',
    orderType: 'DINE_IN',
    tableId: 'T-1',
    tableName: 'Table 1',
    customerName: 'Elena Rostova',
    customerId: 'cust-5',
    customerPhone: '+1 555-0419',
    items: [
      { productId: 'prod-10', name: 'Caramel Macchiato', qty: 1, price: 5.50, total: 5.50, modifiers: [] },
      { productId: 'prod-16', name: 'Artisan Smoked Pastrami (Deli)', qty: 0.35, price: 34.50, total: 12.08, isWeighted: true },
      { productId: 'prod-7', name: 'Basic Croissant', qty: 2, price: 5.58, total: 11.16, modifiers: [] }
    ],
    subtotal: 28.74,
    discount: 1.50,
    tax: 1.63,
    serviceCharge: 2.72,
    tip: 3.50,
    total: 35.09,
    paymentMethod: 'card',
    status: 'COMPLETED'
  },
  {
    id: 'ORD-9818',
    timestamp: new Date(Date.now() - 180 * 60000).toISOString(),
    outletId: 'outlet-2',
    orderType: 'TAKEOUT',
    customerName: 'Marcus Vance',
    customerId: 'cust-4',
    customerPhone: '+1 555-0834',
    items: [
      { productId: 'prod-15', name: 'Organic Colombian Supremo Coffee Beans', qty: 0.5, price: 28.00, total: 14.00, isWeighted: true },
      { productId: 'prod-11', name: 'Iced Vanilla Latte', qty: 2, price: 4.80, total: 9.60, modifiers: [] }
    ],
    subtotal: 23.60,
    discount: 0,
    tax: 1.42,
    serviceCharge: 0,
    tip: 2.00,
    total: 27.02,
    paymentMethod: 'qr',
    status: 'COMPLETED'
  },
  {
    id: 'ORD-9817',
    timestamp: new Date(Date.now() - 140 * 60000).toISOString(),
    outletId: 'outlet-3',
    orderType: 'TAKEOUT',
    customerName: 'Walk-in Beach Guest',
    customerId: 'cust-1',
    customerPhone: '',
    items: [
      { productId: 'prod-9', name: 'Belgian Chocolate Waffle', qty: 2, price: 9.99, total: 19.98, modifiers: [] },
      { productId: 'prod-12', name: 'Matcha Gelato Scoop', qty: 2, price: 6.20, total: 12.40, modifiers: [] },
      { productId: 'prod-14', name: 'Iced Tea Can', qty: 2, price: 2.10, total: 4.20, modifiers: [] }
    ],
    subtotal: 36.58,
    discount: 0,
    tax: 2.19,
    serviceCharge: 0,
    tip: 4.00,
    total: 42.77,
    paymentMethod: 'card',
    status: 'COMPLETED'
  },
  {
    id: 'ORD-9816',
    timestamp: new Date(Date.now() - 210 * 60000).toISOString(),
    outletId: 'outlet-3',
    orderType: 'DINE_IN',
    tableId: 'P-1',
    tableName: 'Patio 1',
    customerName: 'Promenade Visitor',
    customerId: 'cust-1',
    customerPhone: '',
    items: [
      {
        lineId: 'combo-init-1',
        isCombo: true,
        comboId: 'combo-1',
        name: 'Morning Bakery & Coffee Combo',
        qty: 2,
        price: 8.99,
        total: 17.98,
        comboSelections: [
          { stepId: 'step-1', stepTitle: 'Select Pastry', productId: 'prod-7', productName: 'Basic Croissant', upcharge: 0 },
          { stepId: 'step-2', stepTitle: 'Select Handcrafted Beverage', productId: 'prod-10', productName: 'Caramel Macchiato', upcharge: 0 }
        ]
      }
    ],
    subtotal: 17.98,
    discount: 0,
    tax: 1.08,
    serviceCharge: 1.80,
    tip: 2.50,
    total: 23.36,
    paymentMethod: 'cash',
    status: 'COMPLETED'
  }
];

export const INITIAL_RESERVATIONS = [
  {
    id: 'res-101',
    guestName: 'Sophia & Liam Davis',
    guestPhone: '+1 (555) 392-1084',
    guestEmail: 'sophia.davis@example.com',
    partySize: 2,
    tableId: 'T-3',
    tableName: 'Table 3',
    reservationDate: new Date().toISOString().slice(0, 10),
    startTime: '19:30',
    durationMinutes: 90,
    status: 'CONFIRMED',
    depositAmount: 25.00,
    depositPaid: true,
    notes: 'Window table requested, celebrating anniversary 🥂',
    createdAt: new Date(Date.now() - 3600000 * 5).toISOString()
  },
  {
    id: 'res-102',
    guestName: 'David Miller',
    guestPhone: '+1 (555) 781-9023',
    guestEmail: 'dmiller@techcorp.io',
    partySize: 4,
    tableId: 'T-5',
    tableName: 'Table 5',
    reservationDate: new Date().toISOString().slice(0, 10),
    startTime: '20:00',
    durationMinutes: 90,
    status: 'CONFIRMED',
    depositAmount: 0,
    depositPaid: false,
    notes: 'Quiet booth if available',
    createdAt: new Date(Date.now() - 3600000 * 3).toISOString()
  },
  {
    id: 'res-103',
    guestName: 'Marcus Aurelius Group',
    guestPhone: '+1 (555) 882-9912',
    guestEmail: 'marcus@romanbistro.com',
    partySize: 6,
    tableId: 'T-6',
    tableName: 'Booth 1',
    reservationDate: new Date().toISOString().slice(0, 10),
    startTime: '18:00',
    durationMinutes: 120,
    status: 'SEATED',
    seatedAt: new Date(Date.now() - 45 * 60000).toISOString(),
    depositAmount: 50.00,
    depositPaid: true,
    notes: 'Corporate team dinner, please keep tab open',
    createdAt: new Date(Date.now() - 3600000 * 8).toISOString()
  },
  {
    id: 'res-104',
    guestName: 'Claire Bennett',
    guestPhone: '+1 (555) 441-2390',
    guestEmail: 'claire.b@designstudio.org',
    partySize: 2,
    tableId: 'T-1',
    tableName: 'Table 1',
    reservationDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    startTime: '12:30',
    durationMinutes: 60,
    status: 'CONFIRMED',
    depositAmount: 0,
    depositPaid: false,
    notes: 'Business lunch presentation',
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString()
  },
  {
    id: 'res-105',
    guestName: 'Alexander Sterling',
    guestPhone: '+1 (555) 919-8800',
    guestEmail: 'a.sterling@luxuryrealty.com',
    partySize: 8,
    tableId: 'P-2',
    tableName: 'Patio 2',
    reservationDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    startTime: '19:30',
    durationMinutes: 120,
    status: 'CONFIRMED',
    depositAmount: 100.00,
    depositPaid: true,
    notes: 'Birthday celebration — Bringing own dessert cake',
    createdAt: new Date(Date.now() - 3600000 * 12).toISOString()
  }
];

export const DEFAULT_SECONDARY_DENOMINATIONS = [
  { id: 'sec-denom-500', label: '500', value: 500, type: 'Note', enabled: true },
  { id: 'sec-denom-200', label: '200', value: 200, type: 'Note', enabled: true },
  { id: 'sec-denom-100', label: '100', value: 100, type: 'Note', enabled: true },
  { id: 'sec-denom-50', label: '50', value: 50, type: 'Note', enabled: true },
  { id: 'sec-denom-20', label: '20', value: 20, type: 'Note', enabled: true },
  { id: 'sec-denom-10', label: '10', value: 10, type: 'Note', enabled: true },
  { id: 'sec-denom-5', label: '5', value: 5, type: 'Note', enabled: true },
  { id: 'sec-denom-2', label: '2', value: 2, type: 'Coin', enabled: true },
  { id: 'sec-denom-1', label: '1', value: 1, type: 'Coin', enabled: true },
  { id: 'sec-denom-050', label: '0.50', value: 0.5, type: 'Coin', enabled: true },
  { id: 'sec-denom-020', label: '0.20', value: 0.2, type: 'Coin', enabled: true },
  { id: 'sec-denom-010', label: '0.10', value: 0.1, type: 'Coin', enabled: true },
  { id: 'sec-denom-005', label: '0.05', value: 0.05, type: 'Coin', enabled: true },
];

export const INITIAL_COMBOS = [
  {
    id: 'combo-1',
    name: 'Morning Bakery & Coffee Combo',
    description: 'Choice of fresh bakery item + any handcrafted coffee. Start your morning right!',
    badge: 'Popular Breakfast',
    comboPrice: 8.99,
    savingsEstimate: 2.50,
    image: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=600&q=80',
    steps: [
      {
        id: 'step-1',
        title: 'Select Pastry / Croissant',
        required: true,
        options: [
          { productId: 'prod-7', name: 'Basic Croissant', upcharge: 0 },
          { productId: 'prod-5', name: 'Sweet Sugar Croissant', upcharge: 1.00 },
          { productId: 'prod-8', name: 'Reddish Color Croissant', upcharge: 1.50 },
          { productId: 'prod-3', name: 'Berry Whipped Cream Croissant', upcharge: 2.00 }
        ]
      },
      {
        id: 'step-2',
        title: 'Select Handcrafted Beverage',
        required: true,
        options: [
          { productId: 'prod-10', name: 'Caramel Macchiato', upcharge: 0 },
          { productId: 'prod-11', name: 'Iced Vanilla Latte', upcharge: 0 },
          { productId: 'prod-14', name: 'Iced Tea Can', upcharge: 0 }
        ]
      }
    ]
  },
  {
    id: 'combo-2',
    name: 'Deluxe Lunch Meal Deal',
    description: 'Savory sandwich croissant + gourmet dessert/scoop + refreshing beverage.',
    badge: 'Best Value Lunch',
    comboPrice: 15.99,
    savingsEstimate: 4.70,
    image: 'https://images.unsplash.com/photo-1530610476181-d83430b64dcd?auto=format&fit=crop&w=600&q=80',
    steps: [
      {
        id: 'step-1',
        title: 'Select Main Course',
        required: true,
        options: [
          { productId: 'prod-2', name: 'Smoke Tenderloin Slice Croissant', upcharge: 0 },
          { productId: 'prod-1', name: 'Almond Brown Sugar Croissant', upcharge: 1.00 }
        ]
      },
      {
        id: 'step-2',
        title: 'Select Dessert / Gelato',
        required: true,
        options: [
          { productId: 'prod-12', name: 'Matcha Gelato Scoop', upcharge: 0 },
          { productId: 'prod-9', name: 'Belgian Chocolate Waffle', upcharge: 2.50 }
        ]
      },
      {
        id: 'step-3',
        title: 'Select Drink',
        required: true,
        options: [
          { productId: 'prod-13', name: 'Bottled Mineral Water', upcharge: 0 },
          { productId: 'prod-14', name: 'Iced Tea Can', upcharge: 0.50 },
          { productId: 'prod-10', name: 'Caramel Macchiato', upcharge: 2.00 },
          { productId: 'prod-11', name: 'Iced Vanilla Latte', upcharge: 1.50 }
        ]
      }
    ]
  },
  {
    id: 'combo-3',
    name: 'Sweet Treat & Gelato Pair',
    description: 'Warm Belgian waffle or dessert croissant paired with artisan gelato.',
    badge: 'Afternoon Indulgence',
    comboPrice: 11.49,
    savingsEstimate: 3.20,
    image: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80',
    steps: [
      {
        id: 'step-1',
        title: 'Choose Warm Treat',
        required: true,
        options: [
          { productId: 'prod-9', name: 'Belgian Chocolate Waffle', upcharge: 0 },
          { productId: 'prod-4', name: 'Choco Slice with Chocolate Topping', upcharge: 1.00 }
        ]
      },
      {
        id: 'step-2',
        title: 'Choose Scoop / Drink',
        required: true,
        options: [
          { productId: 'prod-12', name: 'Matcha Gelato Scoop', upcharge: 0 },
          { productId: 'prod-10', name: 'Caramel Macchiato', upcharge: 0.50 }
        ]
      }
    ]
  }
];


