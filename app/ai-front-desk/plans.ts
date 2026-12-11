export const PLANS = {
  starter: { name: "Starter", setup: 997, monthly: 197 },
  pro: { name: "Pro", setup: 1997, monthly: 397 }
} as const;

export const CONTACT_EMAIL = "hello@getmarketechdigital.com";

export const money = (n: number) =>
  new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(n);
