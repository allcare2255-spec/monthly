import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        // 영단어 퀴즈 등 정적 퀴즈 페이지: 카톡 안 브라우저가 예전 페이지를 저장해 두고 다시 보여주지 않게
        source: "/quiz/:file*.html",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },
    ];
  },
};

export default nextConfig;
