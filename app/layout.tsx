import "./style.css";
import type { Metadata } from "next";
const title = "이즈뷰 물류다",
  url = process.env.IZ_URL || "http://localhost:3097",
  path = "/brand/identity/";
export const metadata: Metadata = {
  title: { default: title, template: "%s | " + title },
  metadataBase: new URL(url),
  openGraph: {
    title,
    url,
    description:
      "입고를 신청하고 재고, 출고 내역과 고객 문의 진행 상황을 확인하세요.",
    images: [url + "/brand/share.png"],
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
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
