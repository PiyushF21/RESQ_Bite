import { useState } from 'react';
import { CATEGORIES } from '../../constants';

// Shows the category emoji when a listing has no photo, or its photo no longer loads.
export default function FoodImage({ listing }) {
  const [failed, setFailed] = useState(false);

  if (listing.image_url && !failed) {
    return (
      <img
        src={listing.image_url}
        alt={listing.item_name}
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
      />
    );
  }

  const emoji = CATEGORIES.find(category => category.value === listing.category)?.emoji || '🍽️';
  return (
    <div aria-hidden="true" className="absolute inset-0 bg-stone-200 flex items-center justify-center text-6xl pb-8">
      {emoji}
    </div>
  );
}
