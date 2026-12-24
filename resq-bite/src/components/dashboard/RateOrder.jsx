import { useState } from 'react';
import { Star } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { submitReview } from '../../services/api';

export default function RateOrder({ order, onRated }) {
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();
  const rated = Number(order.user_rating) || 0;

  const rate = async (rating) => {
    setSaving(true);
    try {
      await submitReview({ order_id: order.id, rating });
      showToast('Thanks for your rating!', 'success');
      onRated(order.id, rating);
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center gap-2 mt-3 text-sm font-medium text-stone-500">
      {rated ? 'Your rating' : 'Rate this order'}
      <div className="flex">
        {[1, 2, 3, 4, 5].map(value => (
          <button
            key={value}
            disabled={saving || rated > 0}
            onClick={() => rate(value)}
            aria-label={`${value} out of 5`}
            className="p-1 enabled:hover:scale-110 transition-transform"
          >
            <Star className={`w-5 h-5 ${value <= rated ? 'fill-amber-400 text-amber-400' : 'text-stone-400'}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
