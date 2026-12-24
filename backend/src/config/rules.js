// Listings with at least this many items go to NGOs instead of students.
const BULK_THRESHOLD = 10;
const CO2_PER_ITEM_KG = 2.5;
const FOOD_PER_ITEM_KG = 0.8;
// Streak days roll over at midnight in India.
const STREAK_UTC_OFFSET = '+05:30';

module.exports = { BULK_THRESHOLD, CO2_PER_ITEM_KG, FOOD_PER_ITEM_KG, STREAK_UTC_OFFSET };
