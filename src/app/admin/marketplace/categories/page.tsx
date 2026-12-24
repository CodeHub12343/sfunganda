"use client";

import { useState } from "react";
import { Badge, Banner, Button, Card, ConfirmDialog, EmptyState, Sheet, Skeleton, useAdminToast } from "@/components/admin-mobile";
import { Check, Thumb, errorText, useShop, type Category, type Overview } from "@/components/marketplace/admin";
import { Items, Label, Muted, Page, Row, Stack, Title } from "@/components/partner/kit";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

type Draft = { id: string | null; name: string; description: string; icon: string; active: boolean };
const EMPTY: Draft = { id: null, name: "", description: "", icon: "", active: true };

export default function CategoriesPage() {
  const toast = useAdminToast();
  const { data, setData, error, reload } = useShop<Category[]>("/categories");
  const rights = useShop<Overview>("").data;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(path: string, method: string, json: object | undefined, done: string) {
    setBusy(true);
    try {
      const next = await api<Category[] | Category>(`/admin/marketplace/categories${path}`, { method, json });
      if (Array.isArray(next)) setData(next);
      else reload();
      if (done) toast.push({ message: done, tone: "success" });
      setDraft(null);
    } catch (e) {
      toast.push({ message: errorText(e), tone: "danger" });
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  }
  function moveUp(i: number) {
    const ids = data!.map((c) => c.id);
    [ids[i - 1], ids[i]] = [ids[i]!, ids[i - 1]!];
    void send("/order", "PUT", { ids }, "");
  }

  const manage = rights?.can_manage;
  return (
    <Page>
      <Row style={{ justifyContent: "space-between" }}>
        <Title>Categories</Title>
        {manage && data && data.length > 0 && <Button onClick={() => setDraft(EMPTY)}>Add category</Button>}
      </Row>
      <Muted>Shoppers browse by category. The order here is the order in the shop.</Muted>
      {error && (
        <Banner tone="danger" title="Categories could not be loaded" action={<Button size="sm" onClick={reload}>Try again</Button>}>
          {error}
        </Banner>
      )}
      {!data && !error && <Skeleton height={220} />}
      {data?.length === 0 && (
        <Card>
          <EmptyState
            title="No categories yet"
            description="Start with eight suggested ones, such as farming, food and handmade. You can rename or hide them at any time."
            action={
              manage && (
                <Row style={{ justifyContent: "center" }}>
                  <Button disabled={busy} onClick={() => void send("/suggested", "POST", {}, "Suggested categories added")}>
                    Add suggested categories
                  </Button>
                  <Button variant="secondary" onClick={() => setDraft(EMPTY)}>Add my own</Button>
                </Row>
              )
            }
          />
        </Card>
      )}
      {data && data.length > 0 && (
        <Card>
          <Items>
            {data.map((c, i) => (
              <li key={c.id}>
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                  <Thumb aria-hidden>{c.icon || c.name.charAt(0)}</Thumb>
                  <div style={{ minWidth: 0 }}>
                    <strong>{c.name}</strong>
                    <small>{c.products === 1 ? "1 product" : `${c.products} products`}</small>
                    {!c.active && <Badge>Hidden</Badge>}
                  </div>
                </div>
                {manage && (
                  <Row>
                    <Button variant="ghost" disabled={busy || i === 0} aria-label={`Move ${c.name} up`} onClick={() => moveUp(i)}>
                      Move up
                    </Button>
                    <Button variant="secondary" aria-label={`Edit ${c.name}`} onClick={() => setDraft(c)}>Edit</Button>
                  </Row>
                )}
              </li>
            ))}
          </Items>
        </Card>
      )}

      <Sheet
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? "Edit category" : "Add category"}
        footer={
          <Button
            fullWidth
            disabled={busy || !draft?.name.trim()}
            onClick={() => {
              const { id, name, description, icon, active } = draft!;
              void send(id ? `/${id}` : "", id ? "PUT" : "POST", { name, description, icon, active }, "Category saved");
            }}
          >
            {busy ? "Saving…" : "Save category"}
          </Button>
        }
      >
        {draft && (
          <Stack>
            <Label>
              Name
              <input maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </Label>
            <Label>
              Short description
              <input maxLength={300} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </Label>
            <Label>
              Picture symbol
              <small>One emoji, for example ☕</small>
              <input maxLength={8} value={draft.icon} onChange={(e) => setDraft({ ...draft, icon: e.target.value })} />
            </Label>
            <Check>
              <input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} />
              Show in the shop
            </Check>
            {!draft.active && <Muted>Products in a hidden category are hidden too.</Muted>}
            {draft.id && (
              <Button
                variant="ghost"
                onClick={() => {
                  setRemoving(data!.find((c) => c.id === draft.id)!);
                  setDraft(null);
                }}
              >
                Delete category
              </Button>
            )}
          </Stack>
        )}
      </Sheet>
      <ConfirmDialog
        open={removing !== null}
        onCancel={() => setRemoving(null)}
        onConfirm={() => void send(`/${removing!.id}`, "DELETE", undefined, "Category deleted")}
        title={`Delete ${removing?.name ?? ""}?`}
        description="This cannot be undone. A category with products cannot be deleted."
        confirmLabel="Delete"
        destructive
        loading={busy}
      />
    </Page>
  );
}
