import { redirect } from "next/navigation";

// There is no online payment yet, so old links lead to the cart, which says so.
export default function CheckoutPage() {
  redirect("/marketplace/cart");
}
