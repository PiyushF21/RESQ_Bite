import { useEffect, useState } from 'react';
import { MapPin, Star, Store } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { getRestaurantProfile, updateRestaurantProfile } from '../../services/api';
import Navbar from '../layout/Navbar';
import LoadingSpinner from '../ui/LoadingSpinner';

const FIELDS = [
  { name: 'business_name', label: 'Restaurant name', required: true, maxLength: 150 },
  { name: 'address', label: 'Address', maxLength: 255 },
  { name: 'phone', label: 'Phone', type: 'tel', maxLength: 20 },
  { name: 'cuisine_type', label: 'Cuisine', maxLength: 100 }
];
const inputStyle = 'w-full px-4 py-3 rounded-2xl bg-stone-50 border border-stone-200 focus:outline-none focus:border-emerald-500 font-medium';

export default function RestaurantProfile() {
  const [profile, setProfile] = useState(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    getRestaurantProfile().then(setProfile).catch(() => setFailed(true));
  }, []);

  const change = (e) => setProfile(prev => ({ ...prev, [e.target.name]: e.target.value }));
  const hasLocation = profile?.latitude != null && profile?.longitude != null;

  const locate = () => {
    if (!navigator.geolocation) return showToast('Your browser does not support location', 'error');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setProfile(prev => ({ ...prev, latitude: coords.latitude, longitude: coords.longitude }));
        showToast('Location added. Save to keep it.', 'info');
      },
      () => showToast('Could not read your location', 'error')
    );
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const details = { description: profile.description || '' };
      FIELDS.forEach(({ name }) => { details[name] = profile[name] || ''; });
      if (hasLocation) {
        details.latitude = Number(profile.latitude);
        details.longitude = Number(profile.longitude);
      }
      setProfile(await updateRestaurantProfile(details));
      showToast('Profile saved', 'success');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F2] font-sans pb-12">
      <Navbar />
      <main className="max-w-2xl mx-auto px-6 mt-8">
        <h1 className="text-3xl font-black text-stone-900 mb-6 flex items-center gap-3">
          <Store className="w-7 h-7 text-emerald-600" />
          Restaurant Profile
        </h1>

        {failed ? (
          <p className="font-medium text-stone-600">Could not load your profile. Refresh the page to try again.</p>
        ) : !profile ? (
          <LoadingSpinner />
        ) : (
          <form onSubmit={save} className="bg-white rounded-3xl p-8 shadow-sm border border-stone-200 space-y-5">
            <p className="flex items-center gap-2 font-bold text-stone-700">
              <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
              {profile.total_reviews > 0 ? `${Number(profile.rating).toFixed(1)} from ${profile.total_reviews} ratings` : 'No ratings yet'}
            </p>

            {FIELDS.map(({ name, label, type = 'text', ...rules }) => (
              <div key={name}>
                <label htmlFor={name} className="block text-sm font-bold text-stone-700 mb-1">{label}</label>
                <input id={name} name={name} type={type} {...rules} value={profile[name] || ''} onChange={change} className={inputStyle} />
              </div>
            ))}

            <div>
              <label htmlFor="description" className="block text-sm font-bold text-stone-700 mb-1">About</label>
              <textarea id="description" name="description" rows="3" maxLength={1000} value={profile.description || ''} onChange={change} className={inputStyle} />
            </div>

            <button type="button" onClick={locate} className="w-full py-3 rounded-2xl border border-stone-200 font-bold text-stone-700 hover:bg-stone-50 transition-colors flex items-center justify-center gap-2">
              <MapPin className="w-5 h-5" />
              {hasLocation ? 'Update map location to where I am' : 'Use my current location for the map'}
            </button>

            <button disabled={saving} type="submit" className="w-full py-4 bg-stone-900 text-white rounded-2xl font-bold hover:bg-emerald-600 transition-colors disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
