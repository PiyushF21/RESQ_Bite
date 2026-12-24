const { z } = require('zod');

const restaurantSchema = z.object({
    business_name: z.string().trim().min(2).max(150),
    address: z.string().trim().max(255),
    phone: z.string().trim().max(20),
    cuisine_type: z.string().trim().max(100),
    description: z.string().trim().max(1000),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180)
}).partial();

module.exports = { restaurantSchema };
