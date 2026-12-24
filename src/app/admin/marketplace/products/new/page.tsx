"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, useAdminToast } from "@/components/admin-mobile";
import { errorText, useShop, type Ownership, type Product, type Supplier } from "@/components/marketplace/admin";
import { Label, LinkPills, Muted, Page, Stack, Title } from "@/components/partner/kit";
import NextLink from "next/link";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Only what is needed to save a draft. The rest is filled in on its own page. */
export default function NewProductPage() {
  const router = useRouter();
  const toast = useAdminToast();
  const suppliers = useShop<Supplier[]>("/suppliers").data;
  const [name, setName] = useState("");
  const [ownership, setOwnership] = useState<Ownership>("foundation");
  const [supplier, setSupplier] = useState("");
  const [busy, setBusy] = useState(false);
  const choices = suppliers?.filter((s) => s.ownership === ownership && s.status !== "rejected") ?? [];

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const made = await api<Product>("/admin/marketplace/products", {
        json: {
          name,
          ownership,
          supplier_id: ownership === "foundation" ? null : supplier || null,
          stock_mode: ownership === "dropship" ? "supplier" : "counted",
        },
      });
      router.replace(`/admin/marketplace/products/${made.id}`);
    } catch (err) {
      toast.push({ message: errorText(err), tone: "danger" });
      setBusy(false);
    }
  }

  return (
    <Page>
      <Title>Add product</Title>
      <Card>
        <form onSubmit={(e) => void create(e)}>
          <Stack>
            <Label>
              Product name
              <input required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} />
            </Label>
            <Label>
              Who does it come from?
              <select value={ownership} onChange={(e) => { setOwnership(e.target.value as Ownership); setSupplier(""); }}>
                <option value="foundation">Sarah&rsquo;s Foundation (our own product)</option>
                <option value="local">A local supplier in Uganda</option>
                <option value="dropship">A dropshipping supplier who ships it for us</option>
              </select>
            </Label>
            {ownership !== "foundation" && (
              <Label>
                Supplier
                <select value={supplier} onChange={(e) => setSupplier(e.target.value)}>
                  <option value="">Choose later</option>
                  {choices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Label>
            )}
            {ownership !== "foundation" && suppliers && choices.length === 0 && (
              <LinkPills style={{ marginTop: 0 }}><NextLink href="/admin/marketplace/suppliers">Add a supplier first</NextLink></LinkPills>
            )}
            <Muted>This saves a draft. Next you add photos, a price and a description.</Muted>
            <div><Button type="submit" disabled={busy || !name.trim()}>{busy ? "Saving…" : "Save and continue"}</Button></div>
          </Stack>
        </form>
      </Card>
    </Page>
  );
}
