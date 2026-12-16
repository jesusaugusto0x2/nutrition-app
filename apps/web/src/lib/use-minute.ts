import { useEffect, useState } from 'react';

const MINUTE_MS = 60_000;
const currentMinute = () => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;

/**
 * The current minute, for a clock on screen. It looks every second, so the
 * clock changes on time even after the device slept, but the component
 * renders again only when the minute changes.
 */
export function useMinute(): Date {
  const [minute, setMinute] = useState(currentMinute);

  useEffect(() => {
    const interval = setInterval(() => setMinute(currentMinute()), 1000);
    return () => clearInterval(interval);
  }, []);

  return new Date(minute);
}
