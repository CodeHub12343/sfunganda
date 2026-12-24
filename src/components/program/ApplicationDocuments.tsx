"use client";

import { useState } from "react";
import styled from "styled-components";
import { fileToPhoto } from "@/lib/capture";
import {
  removeDocument,
  uploadDocument,
  type ApplicationDocument,
  type ApplicationView,
} from "@/lib/application";

const MAX_BYTES = 4_000_000;
const ACCEPT = "application/pdf,image/jpeg,image/png,.docx";

const KINDS = [
  { key: "registration", label: "Organisation registration", hint: "Required. The certificate or licence.", required: true },
  { key: "safeguarding", label: "Child safeguarding policy", hint: "How you keep children safe, if written down." },
  { key: "facilities", label: "Photos of the home", hint: "Buildings and land. Please avoid children's faces." },
  { key: "operations", label: "Photos of your current work", hint: "Farm, workshop or business. No children's faces." },
  { key: "financials", label: "Financial records", hint: "Accounts or bank statements, if you have them." },
  { key: "business_plan", label: "Business plan", hint: "Your plan or proposal, if written down." },
  { key: "other", label: "Anything else", hint: "Any other document that helps us." },
];

const List = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.85rem;
`;

const Item = styled.li`
  padding: 1rem 1.15rem;
  border: 1px solid ${({ theme }) => theme.colors.borderStrong};
  border-radius: ${({ theme }) => theme.radius.sm};
  background: ${({ theme }) => theme.colors.bgSoft};
`;

const Top = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  > div {
    flex: 1 1 200px;
    min-width: 0;
  }
  strong {
    font-size: 0.95rem;
    color: ${({ theme }) => theme.colors.ink};
  }
  p {
    margin: 0.15rem 0 0;
    font-size: 0.85rem;
    line-height: 1.5;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

const Pick = styled.label<{ $off: boolean }>`
  position: relative;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 1.1rem;
  border-radius: ${({ theme }) => theme.radius.pill};
  border: 1px solid ${({ theme }) => theme.colors.trustBlue};
  background: #fff;
  font-size: 0.9rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.trustBlue};
  cursor: ${({ $off }) => ($off ? "default" : "pointer")};
  opacity: ${({ $off }) => ($off ? 0.55 : 1)};
  input {
    position: absolute;
    inset: 0;
    opacity: 0;
    width: 100%;
    cursor: inherit;
    font-size: 0;
  }
  &:focus-within {
    outline: 3px solid ${({ theme }) => theme.colors.sunriseOrange};
    outline-offset: 2px;
  }
`;

const FileRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: 0.6rem;
  padding-top: 0.6rem;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.88rem;
  color: ${({ theme }) => theme.colors.ink};
  span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  button {
    flex: none;
    min-height: 40px;
    padding: 0 0.5rem;
    border: 0;
    background: none;
    font: inherit;
    font-weight: 600;
    color: #b42318;
    text-decoration: underline;
    cursor: pointer;
  }
`;

const Problem = styled.p`
  margin: 0.6rem 0 0;
  font-size: 0.88rem;
  color: #b42318;
`;

const size = (n: number) =>
  n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`;

export function ApplicationDocuments({
  documents,
  readOnly,
  onChange,
}: {
  documents: ApplicationDocument[];
  readOnly: boolean;
  onChange: (v: ApplicationView) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ kind: string; text: string } | null>(null);

  async function run(kind: string, label: string, work: () => Promise<void>) {
    setBusy(`${kind}:${label}`);
    setProblem(null);
    try {
      await work();
    } catch (e) {
      setProblem({ kind, text: e instanceof Error ? e.message : "Please try again." });
    } finally {
      setBusy(null);
    }
  }

  const add = (kind: string, files: File[]) =>
    run(kind, "Uploading…", async () => {
      for (const file of files) {
        let body: Blob = file;
        if (file.type.startsWith("image/")) {
          // Smaller photos upload on slow connections. If the browser cannot
          // resize one, the original is sent.
          body = await fileToPhoto(file).then(
            (p) => {
              URL.revokeObjectURL(p.url);
              return p.blob;
            },
            () => file
          );
        }
        if (body.size > MAX_BYTES) {
          throw new Error(`"${file.name}" is too large. Files can be up to 4 MB.`);
        }
        onChange(await uploadDocument(kind, body, file.name));
      }
    });

  return (
    <List>
      {KINDS.map((k) => {
        const mine = documents.filter((d) => d.kind === k.key);
        const working = busy?.startsWith(`${k.key}:`) ? busy.slice(k.key.length + 1) : null;
        return (
          <Item key={k.key}>
            <Top>
              <div>
                <strong>{k.label}</strong>
                <p>{k.hint}</p>
              </div>
              {!readOnly && (
                <Pick $off={busy !== null}>
                  <input
                    type="file"
                    multiple
                    accept={ACCEPT}
                    disabled={busy !== null}
                    aria-label={`Add files: ${k.label}`}
                    onChange={(e) => {
                      const files = [...(e.target.files ?? [])];
                      e.target.value = "";
                      if (files.length > 0) void add(k.key, files);
                    }}
                  />
                  {working ?? (mine.length > 0 ? "Add another" : "Choose file")}
                </Pick>
              )}
            </Top>
            {mine.map((d) => (
              <FileRow key={d.id}>
                <span>✓ {d.filename} ({size(d.byte_size)})</span>
                {!readOnly && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    aria-label={`Remove ${d.filename}`}
                    onClick={() =>
                      void run(k.key, "Removing…", async () => onChange(await removeDocument(d.id)))
                    }
                  >
                    Remove
                  </button>
                )}
              </FileRow>
            ))}
            {readOnly && mine.length === 0 && <FileRow><span>No file sent</span></FileRow>}
            {problem?.kind === k.key && <Problem role="alert">{problem.text}</Problem>}
          </Item>
        );
      })}
    </List>
  );
}
