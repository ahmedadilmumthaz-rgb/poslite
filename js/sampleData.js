// Initial sample data for BoliPOS Lite matching reference UI

export const INITIAL_CATEGORIES = [
  { id: 'cat-all', name: 'All', icon: 'sparkles', badgeColor: 'bg-orange-500 text-white' },
  { id: 'cat-signature', name: 'Signature', icon: 'sun', badgeColor: 'bg-amber-100 text-amber-800' },
  { id: 'cat-croissant', name: 'Croissant', icon: 'croissant', badgeColor: 'bg-orange-100 text-orange-800' },
  { id: 'cat-waffle', name: 'Waffle', icon: 'grid', badgeColor: 'bg-yellow-100 text-yellow-800' },
  { id: 'cat-coffee', name: 'Coffee', icon: 'coffee', badgeColor: 'bg-amber-900 text-white' },
  { id: 'cat-icecream', name: 'Ice Cream', icon: 'ice-cream', badgeColor: 'bg-pink-100 text-pink-800' },
  { id: 'cat-drinks', name: 'Drinks', icon: 'cup-soda', badgeColor: 'bg-blue-100 text-blue-800' }
];

export const INITIAL_PRODUCTS = [
  {
    id: 'prod-1',
    name: 'Almond Brown Sugar Croissant',
    description: 'Sweet croissant with topping almond and brown sugar',
    price: 12.98,
    unit: '3 pcs',
    categoryId: 'cat-croissant',
    isSignature: true,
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
    isSignature: true,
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
    isSignature: true,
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
    isSignature: true,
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
    isSignature: false,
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
    isSignature: true,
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
    isSignature: false,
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
    isSignature: true,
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
    isSignature: false,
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
    isSignature: true,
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
    isSignature: false,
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
    isSignature: true,
    image: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80',
    active: true
  }
];

export const INITIAL_CUSTOMERS = [
  { id: 'cust-1', name: 'Walk-in Customer', phone: '-', email: '-' },
  { id: 'cust-2', name: 'Takeaway Order', phone: '-', email: '-' },
  { id: 'cust-3', name: 'Sarah Jenkins (VIP)', phone: '+1 555-0192', email: 'sarah@example.com' },
  { id: 'cust-4', name: 'Table 01 - Dine in', phone: '-', email: '-' },
  { id: 'cust-5', name: 'Table 02 - Dine in', phone: '-', email: '-' }
];

export const MODIFIER_GROUPS = [
  {
    id: 'group-milk',
    name: 'Milk Choice',
    type: 'single',
    options: [
      { id: 'm-whole', name: 'Whole Milk', price: 0 },
      { id: 'm-oat', name: 'Oat Milk', price: 0.75 },
      { id: 'm-almond', name: 'Almond Milk', price: 0.75 },
      { id: 'm-skim', name: 'Skim Milk', price: 0 }
    ]
  },
  {
    id: 'group-syrup',
    name: 'Syrup Flavor',
    type: 'multiple',
    options: [
      { id: 's-vanilla', name: 'Vanilla Syrup', price: 0.50 },
      { id: 's-caramel', name: 'Caramel Syrup', price: 0.50 },
      { id: 's-hazelnut', name: 'Hazelnut Syrup', price: 0.50 }
    ]
  },
  {
    id: 'group-shots',
    name: 'Espresso Shots',
    type: 'single',
    options: [
      { id: 'sh-standard', name: 'Standard Shot', price: 0 },
      { id: 'sh-extra', name: 'Extra Espresso Shot', price: 1.25 },
      { id: 'sh-decaf', name: 'Decaf Beans', price: 0 }
    ]
  },
  {
    id: 'group-prep',
    name: 'Preparation Notes',
    type: 'multiple',
    options: [
      { id: 'p-extra-hot', name: 'Extra Hot', price: 0 },
      { id: 'p-less-ice', name: 'Less Ice', price: 0 },
      { id: 'p-no-whip', name: 'No Whipped Cream', price: 0 },
      { id: 'p-warm', name: 'Warmed / Toasted', price: 0 }
    ]
  }
];

export const INITIAL_OUTLETS = [
  { id: 'outlet-1', name: '☕ BoliFlow Main Espresso Bar', code: 'BF-01', address: '742 Evergreen Terr, Downtown', status: 'ACTIVE' }
];

export const INITIAL_SETTINGS = {
  shopName: 'BoliFlow Café & Takeout',
  shopAddress: '742 Evergreen Terrace, Downtown',
  shopPhone: '+1 (555) 019-2834',
  taxRate: 6, // 6% GST/Tax
  currencySymbol: '$',
  counterName: 'Express Register 01',
  receiptHeader: 'Welcome to BoliFlow Cafe & Takeout',
  receiptFooter: 'Powered by BoliFlow with ♥',
  counterStatus: 'OPEN',
  activeOutletId: 'outlet-1',
  userRole: 'MANAGER',
  subscriptionTier: 'Free BoliFlow SaaS (1 Outlet)',
  autoPrintKOT: true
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
