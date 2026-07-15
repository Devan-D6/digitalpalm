export const rm = (v) =>
  (Number(v) || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const rm0 = (v) =>
  (Number(v) || 0).toLocaleString('en-MY', { maximumFractionDigits: 0 });

export const pct = (v) => `${((Number(v) || 0) * 100).toFixed(0)}%`;

export const pct1 = (v) => {
  const n = (Number(v) || 0) * 100;
  return `${Math.round(n * 10) / 10}%`;
};
