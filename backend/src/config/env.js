require('dotenv').config();
const { z } = require('zod');

const production = process.env.NODE_ENV === 'production';
const flag = z.enum(['true', 'false']).default('false').transform((value) => value === 'true');

const schema = z.object({
    PORT: z.coerce.number().int().positive().default(5000),
    DB_HOST: z.string().min(1),
    DB_PORT: z.coerce.number().int().positive().default(3306),
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string().default(''),
    DB_NAME: z.string().regex(/^\w+$/),
    DB_SSL: flag,
    DB_PRIVATE_NETWORK: flag,
    JWT_SECRET: z.string().min(production ? 32 : 8),
    DEMO_MODE: flag
});

// Stop at startup with a clear message instead of failing on the first request.
const result = schema.safeParse(process.env);
if (!result.success) {
    const problems = result.error.issues.map(({ path, message }) => `  ${path.join('.')}: ${message}`);
    console.error(`Invalid settings. Check backend/.env\n${problems.join('\n')}`);
    process.exit(1);
}

module.exports = { ...result.data, production };
