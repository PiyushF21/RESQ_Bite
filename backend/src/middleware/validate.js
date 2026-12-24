const validate = (schema) => {
    return (req, res, next) => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            const { path, message } = result.error.issues[0];
            const field = path.join('.');
            return res.status(400).json({
                error: field ? `${field}: ${message}` : message,
                errors: result.error.format()
            });
        }
        req.body = result.data;
        next();
    };
};

module.exports = { validate };
