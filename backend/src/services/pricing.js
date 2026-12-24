// Single source of truth for pricing: used for both the price shown and the price charged.
const toPaise = (value) => Math.round(parseFloat(value) * 100);

// Linear decay from base_price (at creation) to min_price (at the pickup deadline).
const getCurrentPrice = (listing, now = new Date()) => {
    const base = toPaise(listing.base_price);
    const min = Math.min(toPaise(listing.min_price), base);
    const start = new Date(listing.created_at).getTime();
    const end = new Date(listing.pickup_end_time).getTime();

    if (end <= start) return min / 100;

    const ratio = Math.min(Math.max((now.getTime() - start) / (end - start), 0), 1);
    return Math.round(base - (base - min) * ratio) / 100;
};

module.exports = { getCurrentPrice };
