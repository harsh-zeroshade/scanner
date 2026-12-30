import { useCallback, useEffect, useRef, useState } from 'react';

export type LocationState = {
  label: string;
  loading: boolean;
  denied: boolean;
  request: () => void;
};

async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`;
    const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
    if (!res.ok) throw new Error('geocode failed');
    const data = await res.json();
    const a = data.address ?? {};
    // Build a short, readable label: "Road/neighbourhood, City"
    const road = a.road ?? a.pedestrian ?? a.footway ?? a.suburb ?? '';
    const city =
      a.city ?? a.town ?? a.village ?? a.county ?? a.state_district ?? a.state ?? '';
    if (road && city) return `${road}, ${city}`;
    if (city) return city;
    return data.display_name?.split(',').slice(0, 2).join(',').trim() ?? 'Your location';
  } catch {
    return 'Your location';
  }
}

export function useLocation(): LocationState {
  const [label, setLabel] = useState<string>('Set delivery location');
  const [loading, setLoading] = useState(false);
  const [denied, setDenied] = useState(false);
  const didAutoRequest = useRef(false);

  const resolve = useCallback((pos: GeolocationPosition) => {
    const { latitude, longitude } = pos.coords;
    reverseGeocode(latitude, longitude).then((addr) => {
      setLabel(addr);
      setLoading(false);
    });
  }, []);

  const handleError = useCallback((err: GeolocationPositionError) => {
    setLoading(false);
    if (err.code === err.PERMISSION_DENIED) setDenied(true);
    // For other errors just fall back to default label silently
  }, []);

  const request = useCallback(() => {
    if (!navigator.geolocation) return;
    setLoading(true);
    setDenied(false);
    navigator.geolocation.getCurrentPosition(resolve, handleError, {
      enableHighAccuracy: false,
      timeout: 8000,
    });
  }, [resolve, handleError]);

  // Auto-request on mount if permission was previously granted (avoid annoying prompt on first open)
  useEffect(() => {
    if (didAutoRequest.current) return;
    didAutoRequest.current = true;
    if (!navigator.geolocation) return;
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((status) => {
        if (status.state === 'granted') request();
      })
      .catch(() => {
        // permissions API not available, skip auto-request
      });
  }, [request]);

  return { label, loading, denied, request };
}
