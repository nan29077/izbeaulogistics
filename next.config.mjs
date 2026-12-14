export default {
  devIndicators: false,
  // 미리보기를 Cloudflare 임시 터널로 열 때 개발 스크립트와 새로고침 연결을 허용한다.
  allowedDevOrigins: ["*.trycloudflare.com"],
  serverExternalPackages: ["pg", "sharp", "exceljs", "bwip-js"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};
