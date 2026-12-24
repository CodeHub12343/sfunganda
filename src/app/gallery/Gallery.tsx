"use client";

import styled from "styled-components";
import { Container, Section } from "@/components/ui/Container";
import { SectionLabel } from "@/components/ui/SectionLabel";

export type GalleryPhoto = {
  id: string;
  url: string | null;
  alt: string | null;
  caption: string | null;
  width: number | null;
  height: number | null;
};

const Head = styled.header`
  padding: clamp(120px, 15vh, 180px) 0 1rem;
  text-align: center;
  h1 {
    font-family: ${({ theme }) => theme.font.heading};
    font-size: clamp(2rem, 5vw, 3rem);
    color: ${({ theme }) => theme.colors.trustBlue};
    margin: 0.5rem 0;
  }
  p {
    color: ${({ theme }) => theme.colors.inkMuted};
    max-width: 60ch;
    margin: 0 auto;
  }
`;

const PhotoGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 1rem;
  margin-top: 1rem;
`;

const PhotoCard = styled.figure`
  margin: 0;
  border-radius: ${({ theme }) => theme.radius.md};
  overflow: hidden;
  background: #f4f6fb;
  border: 1px solid ${({ theme }) => theme.colors.border};
  box-shadow: ${({ theme }) => theme.shadow.soft};
  display: flex;
  flex-direction: column;
  img {
    width: 100%;
    height: 220px;
    object-fit: cover;
    display: block;
  }
  figcaption {
    padding: 0.6rem 0.8rem;
    font-size: 0.85rem;
    color: ${({ theme }) => theme.colors.inkSoft};
  }
`;

const EmptyNote = styled.p`
  text-align: center;
  color: ${({ theme }) => theme.colors.inkMuted};
  padding: 2rem 0;
  font-style: italic;
`;

export function Gallery({ photos = [] }: { photos?: GalleryPhoto[] }) {
  const visiblePhotos = photos.filter((p) => p.url);
  return (
    <>
      <Head>
        <Container>
          <SectionLabel>From the field</SectionLabel>
          <h1>Photo gallery</h1>
          <p>
            Photographs from our work, reviewed by our team and published in line
            with our safeguarding policy.
          </p>
        </Container>
      </Head>
      <Section>
        <Container>
          {visiblePhotos.length === 0 ? (
            <EmptyNote>
              No photos have been published yet. Please check back soon.
            </EmptyNote>
          ) : (
            <PhotoGrid>
              {visiblePhotos.map((photo) => (
                <PhotoCard key={photo.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url ?? ""} alt={photo.alt ?? ""} loading="lazy" />
                  {photo.caption ? <figcaption>{photo.caption}</figcaption> : null}
                </PhotoCard>
              ))}
            </PhotoGrid>
          )}
        </Container>
      </Section>
    </>
  );
}
