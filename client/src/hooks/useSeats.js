import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';

/**
 * Seats + availability for one floor and window. Refreshes when the tab regains
 * focus, which is the documented fallback for the optional Socket.io transport.
 */
export function useSeats({ floorId, startIso, endIso }) {
  const [seats, setSeats] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    if (!floorId || !startIso || !endIso) {
      // Never show a previous window's availability while the form is invalid.
      setSeats([]);
      setLoading(false);
      setError(null);
      return;
    }
    const current = requestId.current + 1;
    requestId.current = current;
    setLoading(true);
    setError(null);
    try {
      const data = await api.seats.availability({ floorId, start: startIso, end: endIso });
      if (requestId.current === current) setSeats(data.seats);
    } catch (err) {
      if (requestId.current === current) {
        setSeats([]);
        setError(err.message);
      }
    } finally {
      if (requestId.current === current) setLoading(false);
    }
  }, [floorId, startIso, endIso]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);

  return { seats, loading, error, refresh: load };
}
