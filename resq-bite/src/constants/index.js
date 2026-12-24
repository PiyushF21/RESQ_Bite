// Default center: New Delhi, India
export const DEFAULT_CENTER = { lat: 28.6139, lng: 77.2090 };
export const DEFAULT_ZOOM = 12;
export const CO2_PER_ITEM = 2.5;
export const CURRENCY_SYMBOL = '₹';

export const CATEGORIES = [
  { value: 'all', label: 'All', emoji: '🍽️' },
  { value: 'veg', label: 'Veg', emoji: '🥬' },
  { value: 'non-veg', label: 'Non-Veg', emoji: '🍗' },
  { value: 'vegan', label: 'Vegan', emoji: '🌱' },
  { value: 'dessert', label: 'Dessert', emoji: '🍮' },
  { value: 'beverage', label: 'Beverage', emoji: '☕' },
  { value: 'snack', label: 'Snack', emoji: '🥟' }
];

export const SORT_OPTIONS = [
  { value: 'ending_soon', label: 'Ending Soon' },
  { value: 'price_low', label: 'Price: Low to High' },
  { value: 'price_high', label: 'Price: High to Low' },
  { value: 'newest', label: 'Newest First' }
];

export const LEVEL_TITLES = {
  NOVICE: 'Novice Rescuer',
  ECO_WARRIOR: 'Eco Warrior',
  FOOD_SAVIOR: 'Food Savior',
  PLANET_GUARDIAN: 'Planet Guardian',
  LEGEND: 'ResQ Legend'
};

export const getLevelTitle = (itemsRescued) => {
  if (itemsRescued < 3) return LEVEL_TITLES.NOVICE;
  if (itemsRescued < 10) return LEVEL_TITLES.ECO_WARRIOR;
  if (itemsRescued < 25) return LEVEL_TITLES.FOOD_SAVIOR;
  if (itemsRescued < 50) return LEVEL_TITLES.PLANET_GUARDIAN;
  return LEVEL_TITLES.LEGEND;
};

export const getLevelEmoji = (itemsRescued) => {
  if (itemsRescued < 3) return '🌱';
  if (itemsRescued < 10) return '⚡';
  if (itemsRescued < 25) return '🦸';
  if (itemsRescued < 50) return '🌍';
  return '👑';
};
