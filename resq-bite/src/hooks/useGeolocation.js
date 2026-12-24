import { useState, useEffect } from 'react';

const isSupported = 'geolocation' in navigator;

const useGeolocation = () => {
  const [position, setPosition] = useState({ lat: 28.6139, lng: 77.2090 });
  const [error, setError] = useState(isSupported ? null : 'Geolocation is not supported by your browser');
  const [loading, setLoading] = useState(isSupported);

  useEffect(() => {
    if (!isSupported) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPosition({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
  }, []);

  return { position, error, loading };
};

export { useGeolocation };
export default useGeolocation;
