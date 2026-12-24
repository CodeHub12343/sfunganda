"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import styled from "styled-components";
import { Badge, Banner, Button, Card, ConfirmDialog, Sheet, Skeleton, useAdminToast } from "@/components/admin-mobile";
import {
  Check, Fields, LinkButton, PRODUCT_LABEL, STOCK_LABEL, errorText, photoUrl, useShop,
  type Category, type Overview, type Ownership, type Product, type Supplier,
} from "@/components/marketplace/admin";
import { H2, Label, Muted, Page, Row, Stack, Title, money } from "@/components/partner/kit";
import { ApiClientError, api } from "@/lib/api";
import { fileToPhoto } from "@/lib/capture";

export const dynamic = "force-dynamic";

const MAX_PHOTOS = 8;

/* ───── Form values are kept as typed, and turned into numbers on saving ───── */

const NUMBERS = ["weight_g", "length_mm", "width_mm", "height_mm", "delivery_min_days", "delivery_max_days"] as const;
const PRICES = ["price_cents", "sale_price_cents", "cost_cents", "supplier_shipping_cents"] as const;
const TEXTS = ["name", "sku", "summary", "description", "supplier_ref", "variant_name", "shipping_origin", "return_policy"] as const;
type TextKey = (typeof NUMBERS)[number] | (typeof PRICES)[number] | (typeof TEXTS)[number] | "stock" | "sale_starts_at" | "sale_ends_at" | "category_id" | "supplier_id";
type Form = Record<TextKey, string> & {
  ownership: Ownership;
  stock_mode: "counted" | "supplier";
  supplier_available: boolean;
  featured: boolean;
  variants: { id: string | null; label: string; stock: string }[];
};

function toForm(p: Product): Form {
  const texts = Object.fromEntries(TEXTS.map((k) => [k, p[k]]));
  const numbers = Object.fromEntries(NUMBERS.map((k) => [k, p[k]?.toString() ?? ""]));
  const prices = Object.fromEntries(PRICES.map((k) => [k, p[k] === null ? "" : (p[k]! / 100).toFixed(2)]));
  return {
    ...texts, ...numbers, ...prices,
    stock: String(p.stock),
    sale_starts_at: p.sale_starts_at?.slice(0, 10) ?? "",
    sale_ends_at: p.sale_ends_at?.slice(0, 10) ?? "",
    category_id: p.category_id ?? "",
    supplier_id: p.supplier_id ?? "",
    ownership: p.ownership,
    stock_mode: p.stock_mode,
    supplier_available: p.supplier_available,
    featured: p.featured,
    variants: p.variants.map((v) => ({ ...v, stock: String(v.stock) })),
  } as Form;
}

/** Returns what to send, or the fields that cannot be read. */
function toBody(f: Form) {
  const bad: Record<string, string> = {};
  const whole = (key: string, v: string, empty: number | null) => {
    if (v.trim() === "") return empty;
    if (!/^\d+$/.test(v.trim())) bad[key] = "Use a whole number";
    return Number(v);
  };
  const price = (key: string, v: string) => {
    // Commas only between thousands: "12,50" must not become 1250.
    const t = /^\d{1,3}(,\d{3})+(\.|$)/.test(v.trim()) ? v.trim().replace(/,/g, "") : v.trim();
    if (t === "") return null;
    const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(t);
    if (!m) bad[key] = "Use an amount such as 12.50";
    return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
  };
  const body = {
    ...Object.fromEntries(TEXTS.map((k) => [k, f[k]])),
    ...Object.fromEntries(NUMBERS.map((k) => [k, whole(k, f[k], null)])),
    ...Object.fromEntries(PRICES.map((k) => [k, price(k, f[k])])),
    stock: whole("stock", f.stock, 0),
    sale_starts_at: f.sale_starts_at ? `${f.sale_starts_at}T00:00:00.000Z` : null,
    sale_ends_at: f.sale_ends_at ? `${f.sale_ends_at}T23:59:59.000Z` : null,
    category_id: f.category_id || null,
    supplier_id: f.ownership === "foundation" ? null : f.supplier_id || null,
    ownership: f.ownership,
    stock_mode: f.stock_mode,
    supplier_available: f.supplier_available,
    featured: f.featured,
    variants: f.variants.map((v, i) => ({ id: v.id, label: v.label, stock: whole(`variants.${i}.stock`, v.stock, 0) })),
  };
  return { body, bad };
}

/** True when nothing but stock is different, which needs no new approval. */
function onlyStock(a: Form, b: Form) {
  const rest = (f: Form) => JSON.stringify({ ...f, stock: "", supplier_available: false, variants: f.variants.map((v) => [v.id, v.label]) });
  return rest(a) === rest(b);
}

/* ───── Layout ───── */

const Photos = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
  gap: 12px;
  figure {
    margin: 0;
    display: grid;
    gap: 6px;
    align-content: start;
  }
  img {
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: 18px;
    background: var(--am-bg-soft);
  }
`;
const Pick = styled.label`
  display: grid;
  place-items: center;
  align-content: center;
  gap: 4px;
  aspect-ratio: 1;
  padding: 12px;
  border: 2px dashed var(--am-border-strong);
  border-radius: 18px;
  color: var(--am-brand-600);
  font-size: 14px;
  font-weight: 600;
  text-align: center;
  cursor: pointer;
  &:focus-within {
    outline: 2px solid var(--am-brand-500);
    outline-offset: 2px;
  }
  input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }
`;
const Variant = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 96px;
  gap: 10px;
  align-items: end;
  > button {
    grid-column: 1 / -1;
    justify-self: start;
  }
  padding-bottom: 8px;
  border-bottom: 1px solid var(--am-border);
`;

export default function ProductPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useAdminToast();
  const { data: product, setData: setProduct, error, reload } = useShop<Product>(`/products/${id}`);
  const rights = useShop<Overview>("").data;
  const categories = useShop<Category[]>("/categories").data;
  const suppliers = useShop<Supplier[]>("/suppliers").data;
  const [form, setForm] = useState<Form | null>(null);
  const [saved, setSaved] = useState<Form | null>(null);
  const [bad, setBad] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<"changes" | "archive" | "delete" | null>(null);
  const [note, setNote] = useState("");
  const file = useRef<HTMLInputElement>(null);

  // Photos answer with a new product too, so only a fresh load fills the form.
  useEffect(() => {
    if (product && !form) {
      setForm(toForm(product));
      setSaved(toForm(product));
    }
  }, [product, form]);
  const dirty = form !== null && saved !== null && JSON.stringify(form) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!product || !form || !saved) {
    return (
      <Page>
        <Title>Product</Title>
        {error ? (
          <Banner tone="danger" title="This product could not be loaded" action={<Button size="sm" onClick={reload}>Try again</Button>}>{error}</Banner>
        ) : (
          <Skeleton height={320} />
        )}
      </Page>
    );
  }

  const base = `/admin/marketplace/products/${id}`;
  const editable = Boolean(rights?.can_manage) && product.status !== "archived";
  const currency = product.currency;
  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm({ ...form, [key]: value });
    if (bad[key]) setBad({ ...bad, [key]: "" });
  };
  const fail = (e: unknown) => {
    if (e instanceof ApiClientError && e.fields) setBad(e.fields);
    toast.push({ message: errorText(e), tone: "danger" });
  };
  async function work(name: string, job: () => Promise<void>) {
    setBusy(name);
    try {
      await job();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  /** Saves what changed and answers with the product as it now stands. */
  async function saveNow(): Promise<Product> {
    if (!dirty) return product!;
    const { body, bad: unread } = toBody(form!);
    if (Object.keys(unread).length > 0) throw new ApiClientError("bad_request", "Please check the marked fields", unread);
    const stockOnly = product!.status === "approved" && onlyStock(form!, saved!);
    const next = await api<Product>(stockOnly ? `${base}/stock` : base, {
      method: "PUT",
      json: { ...body, version: product!.version },
    });
    setProduct(next);
    setForm(toForm(next));
    setSaved(toForm(next));
    setBad({});
    return next;
  }
  const save = () =>
    work("save", async () => {
      const was = product.status;
      const next = await saveNow();
      toast.push({
        message: was === "approved" && next.status === "submitted" ? "Saved. It left the shop until a director approves the change" : "Product saved",
        tone: "success",
      });
    });
  const move = (action: "submit" | "approve" | "changes" | "archive" | "restore", done: string, text = "") =>
    work(action, async () => {
      const now = await saveNow();
      const next = await api<Product>(`${base}/status`, { json: { version: now.version, action, note: text } });
      setProduct(next);
      setAsking(null);
      setNote("");
      toast.push({ message: done, tone: "success" });
    });
  const upload = (files: FileList | null) =>
    work("photo", async () => {
      for (const f of Array.from(files ?? []).slice(0, MAX_PHOTOS - product.images.length)) {
        const { blob, url } = await fileToPhoto(f);
        URL.revokeObjectURL(url);
        setProduct(await api<Product>(`${base}/images`, {
          method: "POST",
          headers: { "content-type": "application/octet-stream" },
          body: blob,
        }));
      }
    }).finally(() => {
      if (file.current) file.current.value = "";
    });
  const setPhotos = (ids: string[]) =>
    work("photo", async () => setProduct(await api<Product>(`${base}/images`, { method: "PUT", json: { version: product.version, ids } })));

  const text = (key: TextKey, label: string, opts: { hint?: string; area?: boolean; max?: number; mode?: "decimal" | "numeric"; type?: string } = {}) => (
    <Label key={key}>
      {label}
      {opts.hint && <small>{opts.hint}</small>}
      {opts.area ? (
        <textarea value={form[key]} maxLength={opts.max} onChange={(e) => set(key, e.target.value)} />
      ) : (
        <input type={opts.type ?? "text"} inputMode={opts.mode} value={form[key]} maxLength={opts.max}
          aria-invalid={Boolean(bad[key])} onChange={(e) => set(key, e.target.value)} />
      )}
      {bad[key] && <em role="alert">{bad[key]}</em>}
    </Label>
  );

  const { body } = toBody(form);
  const amounts = body as unknown as Record<(typeof PRICES)[number], number | null>;
  const priceNow = amounts.sale_price_cents ?? amounts.price_cents;
  const margin = priceNow === null || amounts.cost_cents === null ? null : priceNow - amounts.cost_cents - (amounts.supplier_shipping_cents ?? 0);
  const choices = suppliers?.filter((s) => s.ownership === form.ownership && (s.status !== "rejected" || s.id === form.supplier_id)) ?? [];
  const status = PRODUCT_LABEL[product.status];

  return (
    <Page>
      <Title>{product.name}</Title>
      <Card>
        <Stack>
          <Row>
            <Badge tone={status.tone}>{status.label}</Badge>
            <Badge tone={STOCK_LABEL[product.stock_status].tone}>{STOCK_LABEL[product.stock_status].label}</Badge>
          </Row>
          {product.review_note && <Banner tone="warning" title="What needs to change">{product.review_note}</Banner>}
          {product.missing.length > 0 && product.status !== "archived" && (
            <Muted>Before it can go in the shop, it needs {product.missing.join(", ")}.</Muted>
          )}
          {product.hidden_because.length > 0 && <Muted>Approved, but not in the shop because {product.hidden_because.join(" and ")}.</Muted>}
          <Row>
            {rights?.can_approve && ["draft", "changes", "submitted"].includes(product.status) && (
              <Button disabled={busy !== null} onClick={() => void move("approve", "Approved")}>Approve for the shop</Button>
            )}
            {rights?.can_manage && !rights.can_approve && ["draft", "changes"].includes(product.status) && (
              <Button disabled={busy !== null} onClick={() => void move("submit", "Sent for approval")}>Send for approval</Button>
            )}
            {rights?.can_approve && ["submitted", "approved"].includes(product.status) && (
              <Button variant="secondary" onClick={() => setAsking("changes")}>Ask for a change</Button>
            )}
            {product.in_shop && <LinkButton $quiet href={`/marketplace/${product.slug}`}>See it in the shop</LinkButton>}
            {rights?.can_manage && product.status === "archived" && (
              <Button disabled={busy !== null} onClick={() => void move("restore", "Back as a draft")}>Bring back as a draft</Button>
            )}
          </Row>
        </Stack>
      </Card>

      <Card>
        <H2>Photos</H2>
        <Photos>
          {product.images.map((i, n) => (
            <figure key={i.id}>
              <img src={photoUrl(id, i.id)} alt={`${product.name}, photo ${n + 1}`} />
              {editable && (
                <Row>
                  {n > 0 && (
                    <Button size="sm" variant="secondary" disabled={busy !== null} aria-label={`Use photo ${n + 1} first`}
                      onClick={() => void setPhotos([i.id, ...product.images.filter((x) => x.id !== i.id).map((x) => x.id)])}>
                      Use first
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" disabled={busy !== null} aria-label={`Remove photo ${n + 1}`}
                    onClick={() => void setPhotos(product.images.filter((x) => x.id !== i.id).map((x) => x.id))}>
                    Remove
                  </Button>
                </Row>
              )}
            </figure>
          ))}
          {editable && product.images.length < MAX_PHOTOS && (
            <Pick>
              <input ref={file} type="file" accept="image/*" multiple disabled={busy !== null} onChange={(e) => void upload(e.target.files)} />
              {busy === "photo" ? "Working…" : "Add photos"}
            </Pick>
          )}
        </Photos>
      </Card>

      <fieldset disabled={!editable} style={{ display: "contents" }}>
        <Card>
          <H2>About the product</H2>
          <Stack>
            {text("name", "Name", { max: 160 })}
            {text("summary", "One-line summary", { max: 200, hint: "Shown on the product card." })}
            {text("description", "Description", { area: true, max: 8000 })}
            <Fields>
              <Label>
                Category
                <select value={form.category_id} onChange={(e) => set("category_id", e.target.value)}>
                  <option value="">Choose a category</option>
                  {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}{c.active ? "" : " (hidden)"}</option>)}
                </select>
              </Label>
              {text("sku", "SKU", { max: 60, hint: "Your own code for this product." })}
            </Fields>
            <Check>
              <input type="checkbox" checked={form.featured} onChange={(e) => set("featured", e.target.checked)} />
              Show it first in the shop
            </Check>
          </Stack>
        </Card>

        <Card>
          <H2>Where it comes from</H2>
          <Fields>
            <Label>
              Source
              <select value={form.ownership} onChange={(e) => setForm({ ...form, ownership: e.target.value as Ownership, supplier_id: "" })}>
                <option value="foundation">Our own product</option>
                <option value="local">Local supplier</option>
                <option value="dropship">Dropshipping supplier</option>
              </select>
            </Label>
            {form.ownership !== "foundation" && (
              <>
                <Label>
                  Supplier
                  <select value={form.supplier_id} onChange={(e) => set("supplier_id", e.target.value)}>
                    <option value="">Choose a supplier</option>
                    {choices.map((s) => <option key={s.id} value={s.id}>{s.name}{s.status === "approved" ? "" : " (not approved)"}</option>)}
                  </select>
                  {bad.supplier_id && <em role="alert">{bad.supplier_id}</em>}
                </Label>
                {text("supplier_ref", "Supplier's code for it", { max: 120 })}
              </>
            )}
          </Fields>
        </Card>

        <Card>
          <H2>Price in {currency}</H2>
          <Stack>
            <Fields>
              {text("price_cents", "Price", { mode: "decimal" })}
              {text("cost_cents", form.ownership === "foundation" ? "What it costs us" : "What the supplier charges", { mode: "decimal", hint: "Never shown to shoppers." })}
              {text("supplier_shipping_cents", "Shipping we pay the supplier", { mode: "decimal", hint: "Never shown to shoppers." })}
              {text("sale_price_cents", "Sale price", { mode: "decimal", hint: "Leave empty for no sale." })}
              {form.sale_price_cents && text("sale_starts_at", "Sale starts", { type: "date", hint: "Empty means now." })}
              {form.sale_price_cents && text("sale_ends_at", "Last day of the sale", { type: "date", hint: "Empty means no end." })}
            </Fields>
            {margin !== null && (
              <Banner tone={margin < 0 ? "danger" : "info"} title={`${margin < 0 ? "Loss" : "Estimated margin"}: ${money(Math.abs(margin), currency)} each`}>
                This is an estimate, before payment fees and other costs.
              </Banner>
            )}
          </Stack>
        </Card>

        <Card>
          <H2>Stock and choices</H2>
          <Stack>
            <Label>
              How do you know what is in stock?
              <select value={form.stock_mode} onChange={(e) => set("stock_mode", e.target.value as Form["stock_mode"])}>
                <option value="counted">We count it</option>
                <option value="supplier">The supplier tells us</option>
              </select>
            </Label>
            {form.stock_mode === "supplier" ? (
              <Check>
                <input type="checkbox" checked={form.supplier_available} onChange={(e) => set("supplier_available", e.target.checked)} />
                The supplier has it available
              </Check>
            ) : (
              form.variants.length === 0 && text("stock", "Number in stock", { mode: "numeric" })
            )}
            {form.variants.length > 0 && text("variant_name", "What does the shopper choose?", { max: 40, hint: "For example Size or Colour." })}
            {form.variants.map((v, i) => {
              const edit = (over: Partial<typeof v>) => set("variants", form.variants.map((x, n) => (n === i ? { ...x, ...over } : x)));
              return (
                <Variant key={v.id ?? `new-${i}`}>
                  <Label>
                    Option {i + 1}
                    <input maxLength={80} value={v.label} onChange={(e) => edit({ label: e.target.value })} />
                  </Label>
                  {form.stock_mode === "counted" && (
                    <Label>
                      In stock
                      <input inputMode="numeric" value={v.stock} aria-invalid={Boolean(bad[`variants.${i}.stock`])} onChange={(e) => edit({ stock: e.target.value })} />
                    </Label>
                  )}
                  <Button size="sm" variant="ghost" aria-label={`Remove option ${i + 1}`} onClick={() => set("variants", form.variants.filter((_, n) => n !== i))}>
                    Remove
                  </Button>
                </Variant>
              );
            })}
            {bad.variants && <Muted role="alert">{bad.variants}</Muted>}
            <div>
              <Button variant="secondary" disabled={form.variants.length >= 30}
                onClick={() => set("variants", [...form.variants, { id: null, label: "", stock: "0" }])}>
                {form.variants.length ? "Add another option" : "Add sizes, colours or other options"}
              </Button>
            </div>
          </Stack>
        </Card>

        <Card>
          <H2>Delivery and returns</H2>
          <Stack>
            <Fields>
              {text("shipping_origin", "Sent from", { max: 120, hint: "For example Kampala, Uganda." })}
              {text("delivery_min_days", "Fewest days to arrive", { mode: "numeric", hint: "Leave empty if you do not know." })}
              {text("delivery_max_days", "Most days to arrive", { mode: "numeric" })}
              {text("weight_g", "Weight in grams", { mode: "numeric" })}
              {text("length_mm", "Length in mm", { mode: "numeric" })}
              {text("width_mm", "Width in mm", { mode: "numeric" })}
              {text("height_mm", "Height in mm", { mode: "numeric" })}
            </Fields>
            {text("return_policy", "Return policy", { area: true, max: 2000, hint: "Shown to shoppers." })}
          </Stack>
        </Card>
      </fieldset>

      {rights?.can_manage && (
        <Row>
          {editable && (
            <Button disabled={busy !== null || !dirty} onClick={() => void save()}>
              {busy === "save" ? "Saving…" : dirty ? "Save changes" : "All changes saved"}
            </Button>
          )}
          {product.status !== "archived" && <Button variant="ghost" onClick={() => setAsking("archive")}>Archive</Button>}
          {product.can_delete && <Button variant="ghost" onClick={() => setAsking("delete")}>Delete</Button>}
        </Row>
      )}

      <Sheet
        open={asking === "changes"}
        onClose={() => setAsking(null)}
        title="Ask for a change"
        description={product.status === "approved" ? "The product leaves the shop until it is approved again." : undefined}
        footer={
          <Button fullWidth disabled={busy !== null || !note.trim()} onClick={() => void move("changes", "Sent back for a change", note)}>
            Send back
          </Button>
        }
      >
        <Label>
          What needs to change?
          <textarea maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Label>
      </Sheet>
      <ConfirmDialog
        open={asking === "archive" || asking === "delete"}
        onCancel={() => setAsking(null)}
        onConfirm={() =>
          asking === "archive"
            ? void move("archive", "Product archived")
            : void work("delete", async () => {
                await api(base, { method: "DELETE" });
                router.replace("/admin/marketplace/products");
              })
        }
        title={asking === "archive" ? "Archive this product?" : "Delete this product?"}
        description={asking === "archive" ? "It leaves the shop. You can bring it back later." : "The product and its photos are removed. This cannot be undone."}
        confirmLabel={asking === "archive" ? "Archive" : "Delete"}
        destructive
        loading={busy !== null}
      />
    </Page>
  );
}
