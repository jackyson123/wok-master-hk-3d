import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "香港大牌檔・鑊氣神廚 3D · Wok Master HK 3D",
  description:
    "3D 港式大牌檔拋鑊街機遊戲：向上一掃拋鑊，左右拖曳移動鐵鑊接住揚州炒飯、乾炒牛河同避風塘炒蟹；火候入黃金區間拋接觸發 🔥 鑊氣爆發 ×2/×3/×5，仲有 60 秒夜市 Rush 衝分！A cel-shaded 3D Hong Kong dai pai dong wok-tossing arcade game built with Next.js, Three.js and Web Audio.",
  applicationName: "Wok Master HK 3D",
  metadataBase: new URL("https://wok-master-hk-3d.vercel.app"),
  authors: [{ name: "Jacky", url: "https://github.com/jackyson123" }],
  keywords: [
    "香港大牌檔",
    "大牌檔",
    "鑊氣",
    "揚州炒飯",
    "乾炒牛河",
    "避風塘炒蟹",
    "dai pai dong",
    "wok hei",
    "Hong Kong",
    "香港",
    "3D game",
    "Three.js",
    "Next.js",
    "Web Audio",
    "街機",
    "arcade",
    "網頁遊戲",
  ],
  openGraph: {
    title: "香港大牌檔・鑊氣神廚 3D · Wok Master HK 3D",
    description: "一鑊一鏟炒出鑊氣！拋鑊、接食材、火候黃金區間爆發 ×5！",
    type: "website",
    locale: "zh_HK",
    images: ["/og.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "香港大牌檔・鑊氣神廚 3D",
    description: "一鑊一鏟炒出鑊氣！拋鑊、接食材、火候黃金區間爆發 ×5！",
    images: ["/og.png"],
  },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#0d0c24",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant-HK">
      <body>{children}</body>
    </html>
  );
}
