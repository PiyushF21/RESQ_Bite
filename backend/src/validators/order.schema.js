const { z } = require('zod');

const claimSchema = z.object({ listing_id: z.string().min(1).max(36) });

const verifyPickupSchema = z.object({
    pickup_code: z.string().trim().length(6).transform((code) => code.toUpperCase())
});

const reviewSchema = z.object({
    order_id: z.string().min(1).max(36),
    rating: z.number().int().min(1).max(5),
    comment: z.string().max(1000).optional()
});

module.exports = { claimSchema, verifyPickupSchema, reviewSchema };
