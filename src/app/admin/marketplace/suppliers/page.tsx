"use client";

import { useState } from "react";
import {
  Badge, Banner, Button, Card, EmptyState, SearchField, Sheet, Skeleton, useAdminToast,
} from "@/components/admin-mobile";
import {
  FULFILMENT_LABEL, Fields, OWNERSHIP_LABEL, SUPPLIER_LABEL, errorText, useShop,
  type Fulfilment, type Overview, type Supplier,
} from "@/components/marketplace/admin";
import { Items, Label, Muted, Page, Row, Stack, Text, Title } from "@/components/partner/kit";
import { ApiClientError, api } from "@/lib/api";

export const dynamic = "force-dynamic";

type Form = Omit<Supplier, "id" | "status" | "status_reason" | "products">;
const EMPTY: Form = {
  name: "", ownership: "local", contact_person: "", email: "", phone: "", country: "", address: "", website: "",
  product_types: "", fulfilment: "manual", return_policy: "", shipping_terms: "", payment_terms: "", notes: "",
};
const toForm = (s: Supplier): Form => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, s[k as keyof Form]])) as Form;

const LINES: { key: keyof Form; label: string; type?: string; max: number; hint?: string }[] = [
  { key: "contact_person", label: "Contact person", max: 120 },
  { key: "email", label: "Email", type: "email", max: 254 },
  { key: "phone", label: "Phone", type: "tel", max: 40 },
  { key: "country", label: "Country", max: 80 },
  { key: "address", label: "Business address", max: 300 },
  { key: "website", label: "Website", type: "url", max: 300, hint: "Starts with https://" },
  { key: "product_types", label: "What they supply", max: 300 },
];
const NOTES: { key: keyof Form; label: string }[] = [
  { key: "shipping_terms", label: "Shipping arrangement" },
  { key: "payment_terms", label: "How and when they are paid" },
  { key: "return_policy", label: "Their return policy" },
  { key: "notes", label: "Private notes" },
];

export default function SuppliersPage() {
  const toast = useAdminToast();
  const { data, error, reload } = useShop<Supplier[]>("/suppliers");
  const rights = useShop<Overview>("").data;
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ id: string | null; values: Form } | null>(null);
  const [bad, setBad] = useState<Record<string, string>>({});
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const open = data?.find((s) => s.id === openId) ?? null;
  const q = query.trim().toLowerCase();
  const shown = data?.filter((s) => [s.name, s.contact_person, s.country, s.product_types].some((v) => v.toLowerCase().includes(q)));
  const start = (id: string | null, values: Form) => {
    setBad({});
    setForm({ id, values });
  };
  const show = (id: string | null) => {
    setOpenId(id);
    setRefusing(false);
    setReason("");
  };

  async function save() {
    setBusy(true);
    try {
      const saved = await api<Supplier>(`/admin/marketplace/suppliers${form!.id ? `/${form!.id}` : ""}`, {
        method: form!.id ? "PUT" : "POST",
        json: form!.values,
      });
      toast.push({ message: "Supplier saved", tone: "success" });
      setForm(null);
      show(saved.id);
      reload();
    } catch (e) {
      setBad(e instanceof ApiClientError ? (e.fields ?? {}) : {});
      toast.push({ message: errorText(e), tone: "danger" });
    } finally {
      setBusy(false);
    }
  }
  async function decide(status: "approved" | "rejected" | "suspended") {
    setBusy(true);
    try {
      await api(`/admin/marketplace/suppliers/${open!.id}/status`, { json: { status, reason } });
      toast.push({ message: `Supplier ${SUPPLIER_LABEL[status].label.toLowerCase()}`, tone: "success" });
      show(open!.id);
      reload();
    } catch (e) {
      toast.push({ message: errorText(e), tone: "danger" });
    } finally {
      setBusy(false);
    }
  }
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => f && { ...f, values: { ...f.values, [key]: value } });
  const problem = (key: string) => bad[key] && <em role="alert">{bad[key]}</em>;

  return (
    <Page>
      <Row style={{ justifyContent: "space-between" }}>
        <Title>Suppliers</Title>
        {rights?.can_manage && data && data.length > 0 && <Button onClick={() => start(null, EMPTY)}>Add supplier</Button>}
      </Row>
      {error && (
        <Banner tone="danger" title="Suppliers could not be loaded" action={<Button size="sm" onClick={reload}>Try again</Button>}>
          {error}
        </Banner>
      )}
      {!data && !error && <Skeleton height={220} />}
      {data?.length === 0 && (
        <Card>
          <EmptyState
            title="No suppliers yet"
            description="Add the farmers, makers and businesses whose products you will sell. Your own products do not need one."
            action={rights?.can_manage && <Button onClick={() => start(null, EMPTY)}>Add supplier</Button>}
          />
        </Card>
      )}
      {data && data.length > 0 && (
        <>
          <SearchField value={query} onChange={(e) => setQuery(e.target.value)} onClear={() => setQuery("")} placeholder="Search suppliers" />
          <Card>
            {shown!.length === 0 ? (
              <Muted>No supplier matches “{query}”.</Muted>
            ) : (
              <Items>
                {shown!.map((s) => (
                  <li key={s.id}>
                    <div>
                      <strong>{s.name}</strong>
                      <small>
                        {OWNERSHIP_LABEL[s.ownership]} · {s.country} · {s.products === 1 ? "1 product" : `${s.products} products`}
                      </small>
                    </div>
                    <Row>
                      <Badge tone={SUPPLIER_LABEL[s.status].tone}>{SUPPLIER_LABEL[s.status].label}</Badge>
                      <Button variant="secondary" aria-label={`Open ${s.name}`} onClick={() => show(s.id)}>Open</Button>
                    </Row>
                  </li>
                ))}
              </Items>
            )}
          </Card>
        </>
      )}

      <Sheet open={open !== null && form === null} onClose={() => show(null)} title={open?.name}>
        {open && (
          <Stack>
            <Row>
              <Badge tone={SUPPLIER_LABEL[open.status].tone}>{SUPPLIER_LABEL[open.status].label}</Badge>
              <Badge>{OWNERSHIP_LABEL[open.ownership]}</Badge>
            </Row>
            {open.status_reason && <Muted>Reason: {open.status_reason}</Muted>}
            <Items>
              {[...LINES, ...NOTES].map(({ key, label }) =>
                open[key] ? (
                  <li key={key}>
                    <div>
                      <small>{label}</small>
                      <Text style={{ margin: 0 }}>{open[key]}</Text>
                    </div>
                  </li>
                ) : null
              )}
              <li>
                <div>
                  <small>How they get orders</small>
                  <Text style={{ margin: 0 }}>{FULFILMENT_LABEL[open.fulfilment]}</Text>
                  {open.fulfilment === "api" && <small>Not connected yet. Until it is, orders have to be sent by hand.</small>}
                </div>
              </li>
            </Items>
            {refusing ? (
              <>
                <Label>
                  Reason
                  <small>Only staff can see this.</small>
                  <textarea maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
                </Label>
                <Row>
                  <Button variant="danger" disabled={busy || !reason.trim()} onClick={() => void decide(open.status === "approved" ? "suspended" : "rejected")}>
                    {open.status === "approved" ? "Suspend supplier" : "Decline supplier"}
                  </Button>
                  <Button variant="secondary" onClick={() => setRefusing(false)}>Go back</Button>
                </Row>
                {open.status === "approved" && <Muted>Their products leave the shop at once.</Muted>}
              </>
            ) : (
              <Row>
                {rights?.can_approve && open.status !== "approved" && (
                  <Button disabled={busy} onClick={() => void decide("approved")}>Approve supplier</Button>
                )}
                {rights?.can_manage && <Button variant="secondary" onClick={() => start(open.id, toForm(open))}>Edit details</Button>}
                {rights?.can_approve && (open.status === "approved" || open.status === "pending") && (
                  <Button variant="ghost" onClick={() => setRefusing(true)}>{open.status === "approved" ? "Suspend" : "Decline"}</Button>
                )}
              </Row>
            )}
            {!rights?.can_approve && open.status === "pending" && <Muted>A founder or director has to approve this supplier.</Muted>}
          </Stack>
        )}
      </Sheet>

      <Sheet
        open={form !== null}
        onClose={() => setForm(null)}
        dismissible={false}
        title={form?.id ? "Edit supplier" : "Add supplier"}
        footer={
          <Row>
            <Button disabled={busy || !form?.values.name.trim() || !form.values.country.trim()} onClick={() => void save()}>
              {busy ? "Saving…" : "Save supplier"}
            </Button>
            <Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
          </Row>
        }
      >
        {form && (
          <Stack>
            <Label>
              Business name
              <input maxLength={120} value={form.values.name} onChange={(e) => set("name", e.target.value)} aria-invalid={Boolean(bad.name)} />
              {problem("name")}
            </Label>
            <Fields>
              <Label>
                Type of supplier
                <select value={form.values.ownership} onChange={(e) => set("ownership", e.target.value as Form["ownership"])}>
                  <option value="local">Local supplier in Uganda</option>
                  <option value="dropship">Dropshipping supplier</option>
                </select>
              </Label>
              <Label>
                How they get orders
                <select value={form.values.fulfilment} onChange={(e) => set("fulfilment", e.target.value as Fulfilment)}>
                  {Object.entries(FULFILMENT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Label>
              {LINES.map((l) => (
                <Label key={l.key}>
                  {l.label}
                  {l.hint && <small>{l.hint}</small>}
                  <input type={l.type ?? "text"} maxLength={l.max} value={form.values[l.key]}
                    onChange={(e) => set(l.key, e.target.value)} aria-invalid={Boolean(bad[l.key])} />
                  {problem(l.key)}
                </Label>
              ))}
            </Fields>
            {NOTES.map((n) => (
              <Label key={n.key}>
                {n.label}
                <textarea maxLength={2000} value={form.values[n.key]} onChange={(e) => set(n.key, e.target.value)} />
              </Label>
            ))}
          </Stack>
        )}
      </Sheet>
    </Page>
  );
}
