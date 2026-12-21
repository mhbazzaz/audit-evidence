import { useState } from 'react';

export function useDateFilters() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  return {
    from,
    to,
    setFrom,
    setTo,
    reset() {
      setFrom('');
      setTo('');
    },
  };
}
