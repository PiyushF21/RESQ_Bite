import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { verifyPickup } from '../../services/api';
import { CURRENCY_SYMBOL } from '../../constants';

export default function PickupPanel({ orders, onVerified }) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();
  const waiting = orders.filter(order => order.status !== 'collected');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { order } = await verifyPickup(code);
      showToast(`Hand over ${order.quantity}x ${order.item_name} to ${order.customer_name}`, 'success');
      setCode('');
      onVerified();
    } catch (error) {
      showToast(error.message || 'Could not verify this code', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-8 shadow-sm border border-stone-200 mb-8">
      <h2 className="text-2xl font-black text-stone-900 mb-5 flex items-center gap-3">
        <KeyRound className="w-6 h-6 text-emerald-600" />
        Confirm a Pickup
      </h2>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 mb-6">
        <input
          required
          minLength={6}
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          aria-label="Pickup code"
          autoComplete="off"
          placeholder="6-character code"
          className="flex-1 px-4 py-3 rounded-2xl bg-stone-50 border border-stone-200 focus:outline-none focus:border-emerald-500 font-bold tracking-widest"
        />
        <button disabled={loading} type="submit" className="px-6 py-3 bg-stone-900 text-white rounded-2xl font-bold hover:bg-emerald-600 transition-colors disabled:opacity-50">
          {loading ? 'Checking...' : 'Confirm Pickup'}
        </button>
      </form>

      <h3 className="text-sm font-bold text-stone-500 mb-3">Waiting for pickup ({waiting.length})</h3>
      {waiting.length === 0 ? (
        <p className="text-stone-500 font-medium">No orders are waiting.</p>
      ) : (
        <ul className="divide-y divide-stone-100 max-h-60 overflow-y-auto pr-2">
          {waiting.map(order => (
            <li key={order.id} className="py-3 flex items-center justify-between gap-4">
              <div>
                <div className="font-bold text-stone-900">{order.quantity}x {order.item_name}</div>
                <div className="text-sm text-stone-500">{order.customer_name} ({order.customer_role === 'ngo' ? 'NGO' : 'Student'})</div>
              </div>
              <span className="font-bold text-stone-700">
                {order.customer_role === 'ngo' ? 'Free' : `${CURRENCY_SYMBOL}${parseFloat(order.total_price).toFixed(2)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
