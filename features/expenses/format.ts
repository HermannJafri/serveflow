/** ₹1,200 for whole rupees, ₹45.50 when there are paise; a negative sign before the ₹. */
export const rupees = (n: number) => {
  const whole = Number.isInteger(Math.round(n * 100) / 100);
  const text = Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  return `${n < 0 ? "−" : ""}₹${text}`;
};
