import { ImageResponse } from "next/og";
import { ogLines } from "@/lib/seo/ogText";

export const runtime = "edge";

// The share image for an article with no hero image.
//
// It failed on every Arabic title (3,161 errors in the week to 22 December
// 2026: "lookupType: 5 - substFormat: 3 is not yet supported"). With no font
// given, next/og fetches Noto Sans Arabic for the missing glyphs, and Satori's
// OpenType reader cannot parse that font's substitution tables. IBM Plex Sans
// Arabic — the site's own typeface — parses cleanly and is bundled here, Arabic
// and Latin subsets (OFL, see ./fonts/OFL.txt).
const arabicFont = fetch(new URL("./fonts/IBMPlexSansArabic-Bold-arabic.woff", import.meta.url)).then(
  (r) => r.arrayBuffer(),
);
const latinFont = fetch(new URL("./fonts/IBMPlexSansArabic-Bold-latin.woff", import.meta.url)).then(
  (r) => r.arrayBuffer(),
);

const WIDTH = 1200;
const HEIGHT = 630;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = (searchParams.get("title") || "MFM Sport").slice(0, 160);
  const category = (searchParams.get("category") || "").slice(0, 60);

  // Built outside the try (react-hooks lint), but drawn by Satori inside it,
  // in arrayBuffer() below — so a drawing failure is still caught.
  const card = <Card title={title} category={category} />;

  try {
    const [arabic, latin] = await Promise.all([arabicFont, latinFont]);
    const response = new ImageResponse(card, {
      width: WIDTH,
      height: HEIGHT,
      fonts: [
        { name: "Plex", data: arabic, weight: 700, style: "normal" },
        { name: "PlexLatin", data: latin, weight: 700, style: "normal" },
      ],
    });
    // Render now, inside the try: ImageResponse renders lazily into its body
    // stream, so a font or layout failure would otherwise surface after the
    // 200 had been sent, as a truncated image.
    const png = await response.arrayBuffer();
    return new Response(png, {
      headers: {
        "content-type": "image/png",
        "cache-control": "public, immutable, no-transform, max-age=31536000",
      },
    });
  } catch (error) {
    console.error("[og] render failed, serving the default share image", error);
    return Response.redirect(new URL("/images/og-default.png", request.url), 307);
  }
}

function Card({ title, category }: { title: string; category: string }) {
  const lines = ogLines(title, 30, 3);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        alignItems: "flex-end",
        padding: "60px",
        background: "linear-gradient(135deg, #0E0E10 0%, #1A1A1D 100%)",
        fontFamily: "Plex, PlexLatin",
      }}
    >
      {/* Brand, top right where an Arabic reader starts */}
      <div
        style={{
          position: "absolute",
          top: "40px",
          right: "60px",
          display: "flex",
          alignItems: "center",
          gap: "8px",
        }}
      >
        <span style={{ fontSize: "32px", fontWeight: 700, color: "#D92332" }}>MFM</span>
        <span style={{ fontSize: "32px", fontWeight: 700, color: "#F5F5F5" }}>Sport</span>
      </div>

      {category && (
        <div style={{ display: "flex", marginBottom: "16px" }}>
          <span
            style={{
              background: "#D92332",
              color: "white",
              padding: "6px 16px",
              borderRadius: "6px",
              fontSize: "22px",
              fontWeight: 700,
            }}
          >
            {ogLines(category, 60, 1)[0]}
          </span>
        </div>
      )}

      {lines.map((line, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            fontSize: "52px",
            fontWeight: 700,
            color: "#F5F5F5",
            lineHeight: 1.35,
          }}
        >
          {line}
        </div>
      ))}

      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "4px",
          background: "#D92332",
        }}
      />
    </div>
  );
}
