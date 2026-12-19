"use client";

import { ThemeProvider } from "styled-components";
import StyledComponentsRegistry from "./registry";
import { theme } from "@/styles/theme";
import { GlobalStyles } from "@/styles/GlobalStyles";
import { CartProvider } from "@/components/marketplace/CartContext";

export function Providers({
  nonce,
  children,
}: {
  nonce?: string;
  children: React.ReactNode;
}) {
  return (
    <StyledComponentsRegistry nonce={nonce}>
      <ThemeProvider theme={theme}>
        <GlobalStyles />
        <CartProvider>{children}</CartProvider>
      </ThemeProvider>
    </StyledComponentsRegistry>
  );
}
