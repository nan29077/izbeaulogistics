import "./style.css";
import "./home.css";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { share } from "./share";

const path = "/brand/identity/";
export async function generateMetadata(): Promise<Metadata> {
  const { title, description, image, alt, width, height } = share;
  // 개발용 임시 터널은 재연결할 때마다 주소가 바뀐다. 임의의 전달 헤더는 신뢰하지 않는다.
  const host = (await headers()).get("host")?.toLowerCase() || "";
  const tunnel =
    process.env.NODE_ENV === "development" &&
    process.env.IZ_PREVIEW === "1" &&
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com$/.test(host);
  const base = new URL(
    tunnel ? "https://" + host : process.env.IZ_URL || "http://localhost:3097",
  );
  const url = base.origin;
  const src = new URL(image, url).href;
  return {
    title: { default: title, template: "%s | " + title },
    description,
    metadataBase: new URL(url),
    openGraph: {
      type: "website",
      locale: "ko_KR",
      siteName: title,
      title,
      description,
      url,
      images: [
        {
          url: src,
          type: "image/png",
          width,
          height,
          alt,
          ...(base.protocol === "https:" ? { secureUrl: src } : {}),
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: src, alt }],
    },
    icons: {
      icon: [
        { url: path + "favicon.svg", type: "image/svg+xml" },
        ...[16, 32, 48].map((n) => ({
          url: path + "favicon-" + n + ".png",
          sizes: n + "x" + n,
          type: "image/png",
        })),
      ],
      shortcut: "/favicon.ico",
      apple: path + "apple-touch-icon.png",
    },
    manifest: "/site.webmanifest",
  };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
