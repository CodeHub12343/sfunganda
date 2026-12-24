"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banner, Button, Card } from "@/components/admin-mobile";
import { H2, Label, Muted, Stack } from "@/components/partner/kit";
import { api } from "@/lib/api";

/** Gives an approved home its dashboard, or links to the one it has. */
export function PartnerSetup({ applicationId, partnerId, allowed }: { applicationId: string; partnerId: string | null; allowed: boolean }) {
  const router = useRouter();
  const thisMonth = new Date().toISOString().slice(0, 7);
  const [currency, setCurrency] = useState("");
  const [first, setFirst] = useState(thisMonth);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (partnerId) {
    return (
      <Card padding="md">
        <H2>Dashboard</H2>
        <Link href={`/admin/partners/${partnerId}`}>Open this home&rsquo;s dashboard page</Link>
      </Card>
    );
  }
  if (!allowed) return null;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { id } = await api<{ id: string }>("/admin/partners", {
        json: { application_id: applicationId, currency, first_period: first },
      });
      router.push(`/admin/partners/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
      setBusy(false);
    }
  }

  return (
    <Card padding="md">
      <H2>Set up dashboard</H2>
      <form onSubmit={create}>
        <Stack>
          <Muted>Gives this home its own login area for reports, milestones and messages.</Muted>
          {error && <Banner tone="danger">{error}</Banner>}
          <Label>
            Currency the home reports in
            <small>Three letters, for example UGX, KES or USD. It cannot be changed later.</small>
            <input
              required
              minLength={3}
              maxLength={3}
              pattern="[A-Za-z]{3}"
              autoCapitalize="characters"
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
            />
          </Label>
          <Label>
            First month to report on
            <input type="month" required max={thisMonth} value={first} onChange={(e) => setFirst(e.target.value)} />
          </Label>
          <Button type="submit" loading={busy} fullWidth>
            Set up dashboard
          </Button>
        </Stack>
      </form>
    </Card>
  );
}
