const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export const formatINR = (n = 0) => inr.format(n);

// Short form for chart axes: ₹45k, ₹1.2L
export const formatCompactINR = (n = 0) => {
  const abs = Math.abs(n);
  if (abs >= 10000000) return `₹${+(n / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `₹${+(n / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `₹${+(n / 1000).toFixed(0)}k`;
  return `₹${n}`;
};

export const formatShortDate = (d) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export const formatLongDate = (d = new Date()) =>
  d.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export const getGreeting = (d = new Date()) => {
  const h = d.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
};