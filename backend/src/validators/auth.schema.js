const { z } = require('zod');

const registerSchema = z.object({
    full_name: z.string().min(2),
    email: z.string().email(),
    password: z.string().min(6),
    role: z.enum(['student', 'merchant', 'ngo']),
    phone: z.string().optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional()
});

const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1)
});

module.exports = { registerSchema, loginSchema };
