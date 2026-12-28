import type { Metadata } from "next";
import "@fontsource-variable/outfit";
import "./globals.css";
import "./workspace.css";
import "./management.css";
import "./responsive.css";
import "@/components/playback/comparison.css";
import "@/components/playback/settings.css";
import { PreviewSettingsProvider } from "@/hooks/usePreviewSettings";
import { Header } from "@/components/layout/Header";

export const metadata: Metadata = {
  title: { default: "AudioLab · 谱面工作台", template: "%s · AudioLab" },
  description: "在本机推理、预览并管理 4K 音游谱面与模型版本。",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <Header />
        <main className="wrap">
          <PreviewSettingsProvider>{children}</PreviewSettingsProvider>
        </main>
        <footer className="wrap foot">
          <span>AudioLab Studio</span>
          <a
            href="https://anime-eupho.com/"
            target="_blank"
            rel="noopener noreferrer"
          >
            插画 © 武田綾乃・宝島社／「響け！」製作委員会
          </a>
        </footer>
      </body>
    </html>
  );
}
