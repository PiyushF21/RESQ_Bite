const { z } = require('zod');

// HTML forms send numbers as strings, so numeric fields are coerced.
const price = z.coerce.number().positive().max(100000);

const createListingSchema = z.object({
    item_name: z.string().trim().min(1).max(150),
    description: z.string().trim().min(1).max(2000),
    category: z.enum(['veg', 'non-veg', 'vegan', 'dessert', 'beverage', 'snack']).default('veg'),
    quantity_available: z.coerce.number().int().positive().max(1000),
    original_price: price,
    base_price: price,
    min_price: price,
    pickup_end_time: z.coerce.date()
}).superRefine((listing, ctx) => {
    const fail = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (listing.min_price > listing.base_price) fail('min_price', 'Minimum price cannot be higher than the discounted price');
    if (listing.base_price > listing.original_price) fail('base_price', 'Discounted price cannot be higher than the original price');
    if (listing.pickup_end_time <= new Date()) fail('pickup_end_time', 'Pickup deadline must be in the future');
});

module.exports = { createListingSchema };
