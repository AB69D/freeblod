import { ImageResponse } from "next/og";

export const alt = "Free Blood Bank";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg,#c8102e,#9b0d24)", color: "#fff" }}>
        <div style={{ fontSize: 120, marginBottom: 10 }}>🩸</div>
        <div style={{ fontSize: 86, fontWeight: 700 }}>Free Blood Bank</div>
        <div style={{ fontSize: 36, marginTop: 16, opacity: 0.9 }}>Find blood donors in Bangladesh</div>
      </div>
    ),
    size
  );
}
