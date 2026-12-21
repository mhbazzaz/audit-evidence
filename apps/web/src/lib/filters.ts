import { useState } from 'react';
import { todayIso } from './dates';

export function useTodayDateFilters() {
  const [from, setFromState] = useState(() => todayIso());
  const [to, setToState] = useState(() => todayIso());
  const [active, setActive] = useState(false);

  return {
    from,
    to,
    active,
    setFrom(value: string) {
      setFromState(value);
      setActive(true);
    },
    setTo(value: string) {
      setToState(value);
      setActive(true);
    },
    reset() {
      setFromState(todayIso());
      setToState(todayIso());
      setActive(false);
    },
  };
}
