"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Card } from "@/components/admin-mobile";
import { usePartner } from "@/components/partner/PartnerShell";
import {
  ACHIEVEMENT_LABEL,
  H2,
  Items,
  Label,
  Muted,
  Page,
  Row,
  Stack,
  Text,
  Title,
  Two,
  day,
} from "@/components/partner/kit";

export default function OurHome() {
  const { data, act, busy } = usePartner();
  const { home } = data;
  const [profile, setProfile] = useState(home.profile);
  const [adding, setAdding] = useState(false);
  const [story, setStory] = useState({ title: "", story: "", happened_on: "" });
  const field = (k: keyof typeof profile) => ({
    value: profile[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setProfile({ ...profile, [k]: e.target.value }),
  });
  const today = new Date().toISOString().slice(0, 10);

  return (
    <Page>
      <Title>Our home</Title>
      <Two>
        <Card padding="md">
          <H2>Achievements</H2>
          <Stack>
            <Muted>
              Tell supporters about something you are proud of. The foundation approves it before anyone sees it. Please do
              not name any child.
            </Muted>
            {data.achievements.length > 0 && (
              <Items>
                {data.achievements.map((a) => (
                  <li key={a.id}>
                    <div>
                      <strong>{a.title}</strong>
                      <small>{day(a.happened_on)}</small>
                      <Text>{a.story}</Text>
                      {a.staff_note && <small>From the foundation: {a.staff_note}</small>}
                    </div>
                    <Row>
                      <Badge tone={ACHIEVEMENT_LABEL[a.status].tone}>{ACHIEVEMENT_LABEL[a.status].label}</Badge>
                      {(a.status === "submitted" || a.status === "published") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          loading={busy === a.id}
                          onClick={() => act(a.id, `/achievements/${a.id}/withdraw`, "POST", {}, "Taken back")}
                        >
                          Take back
                        </Button>
                      )}
                    </Row>
                  </li>
                ))}
              </Items>
            )}
            {adding ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await act("achievement", "/achievements", "POST", story, "Sent for approval")) {
                    setStory({ title: "", story: "", happened_on: "" });
                    setAdding(false);
                  }
                }}
              >
                <Stack>
                  <Label>
                    Title
                    <input required maxLength={160} value={story.title} onChange={(e) => setStory({ ...story, title: e.target.value })} />
                  </Label>
                  <Label>
                    When did it happen?
                    <input type="date" required max={today} value={story.happened_on} onChange={(e) => setStory({ ...story, happened_on: e.target.value })} />
                  </Label>
                  <Label>
                    What happened?
                    <textarea required maxLength={3000} value={story.story} onChange={(e) => setStory({ ...story, story: e.target.value })} />
                  </Label>
                  <Row>
                    <Button type="submit" loading={busy === "achievement"}>
                      Send for approval
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
                      Cancel
                    </Button>
                  </Row>
                </Stack>
              </form>
            ) : (
              <div>
                <Button variant="secondary" onClick={() => setAdding(true)}>
                  Add an achievement
                </Button>
              </div>
            )}
          </Stack>
        </Card>

        <Page>
          <Card padding="md">
            <H2>Contact details</H2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act("profile", "/profile", "PUT", profile, "Details saved");
              }}
            >
              <Stack>
                <Muted>Only the foundation sees these.</Muted>
                <Label>
                  About your home
                  <textarea maxLength={3000} {...field("about")} />
                </Label>
                <Label>
                  Phone
                  <input type="tel" maxLength={32} {...field("phone")} />
                </Label>
                <Label>
                  Email
                  <input type="email" maxLength={254} {...field("email")} />
                </Label>
                <Label>
                  Website (optional)
                  <input type="url" maxLength={300} placeholder="https://" {...field("website")} />
                </Label>
                <div>
                  <Button type="submit" loading={busy === "profile"}>
                    Save
                  </Button>
                </div>
              </Stack>
            </form>
          </Card>
          <Card padding="md">
            <H2>
              Public page
              <Badge tone={home.listing.public ? "success" : "neutral"}>{home.listing.public ? "Public" : "Not public"}</Badge>
            </H2>
            <Stack>
              <Muted>
                {home.listing.public
                  ? "Supporters can see your home and project in the lineup."
                  : home.listing.allowed
                    ? "You have given permission. The foundation decides when to publish your page."
                    : "Your home is not shown in the public lineup."}
              </Muted>
              {home.listing.slug && <Link href={`/lineup/${home.listing.slug}`} style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>See your page</Link>}
              <div>
                <Button
                  variant="secondary"
                  loading={busy === "listing"}
                  onClick={() =>
                    act(
                      "listing",
                      "/public-listing",
                      "PUT",
                      { consent: !home.listing.allowed },
                      home.listing.allowed ? "Your page is no longer public" : "Permission given"
                    )
                  }
                >
                  {home.listing.allowed ? "Do not show us publicly" : "Allow a public page"}
                </Button>
              </div>
            </Stack>
          </Card>
        </Page>
      </Two>
    </Page>
  );
}
