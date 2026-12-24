// The app and API share one origin (Vite proxies /api in development),
// so the browser attaches the HttpOnly session cookie by itself.
const request = async (path, { method = 'GET', body } = {}) => {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'Something went wrong');
  return data;
};

// Auth
export const getCurrentUser = () => request('/auth/me');
export const register = (data) => request('/auth/register', { method: 'POST', body: data });
export const login = (email, password) => request('/auth/login', { method: 'POST', body: { email, password } });
export const logout = () => request('/auth/logout', { method: 'POST' });

// Listings
export const getActiveListings = (params = {}) => request(`/listings/active?${new URLSearchParams(params)}`);
export const getDonations = () => request('/listings/donations');
export const createListing = (data) => request('/listings', { method: 'POST', body: data });
export const deleteListing = (id) => request(`/listings/${id}`, { method: 'DELETE' });
export const getMerchantListings = () => request('/listings/merchant');
export const getMerchantStats = () => request('/listings/merchant/stats');

// Orders
export const claimItem = (listingId) => request('/orders/claim', { method: 'POST', body: { listing_id: listingId } });
export const claimDonation = (listingId) => request('/orders/donations/claim', { method: 'POST', body: { listing_id: listingId } });
export const getOrderHistory = () => request('/orders/history');
export const getMerchantOrders = () => request('/orders/merchant');
export const verifyPickup = (pickupCode) => request('/orders/verify-pickup', { method: 'POST', body: { pickup_code: pickupCode } });

// Stats
export const getStats = () => request('/stats');
export const getLeaderboard = () => request('/stats/leaderboard');
export const getGlobalStats = () => request('/stats/global');

// Reviews
export const submitReview = (data) => request('/reviews', { method: 'POST', body: data });

// Notifications
export const getNotifications = () => request('/notifications');
export const markAllNotificationsRead = () => request('/notifications/read-all', { method: 'PUT' });

// Restaurant
export const getRestaurantProfile = () => request('/restaurants/profile');
export const updateRestaurantProfile = (data) => request('/restaurants/profile', { method: 'PUT', body: data });

// Demo
export const fastForward = () => request('/demo/fast-forward', { method: 'POST' });
