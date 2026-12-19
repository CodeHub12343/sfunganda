// Marketplace design tokens — extends the main theme for ecommerce-specific UI
export const mp = {
  colors: {
    price: "#0B1F3A",
    priceOld: "#9CA3AF",
    sale: "#DC2626",
    stock: "#16A34A",
    lowStock: "#F59E0B",
    outOfStock: "#9CA3AF",
    rating: "#F7B733",
    cartBadge: "#F28C28",
    categoryBg: "#F8FAFC",
  },
  grid: {
    card: "minmax(0, 1fr)",
    gap: "20px",
  },
} as const;
