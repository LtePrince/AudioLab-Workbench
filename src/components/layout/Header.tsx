"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AudioLines,
  LibraryBig,
  Boxes,
  ChartNoAxesCombined,
} from "lucide-react";
import { useFeed } from "@/hooks/useFeed";
import { health } from "@/lib/api/client";
const nav = [
  ["/", "工作台", AudioLines],
  ["/library", "曲目库", LibraryBig],
  ["/models", "模型版本", Boxes],
  ["/training", "训练记录", ChartNoAxesCombined],
] as const;

export function Header() {
  const path = usePathname();
  const { data, error } = useFeed(health, 20000);
  return (
    <header className="site-header">
      <div className="wrap bar">
        <Link href="/" className="brand" aria-label="AudioLab 首页">
          <span aria-hidden />
          AudioLab
        </Link>
        <nav aria-label="主导航">
          {nav.map(([href, label, Icon]) => (
            <Link
              key={href}
              href={href}
              aria-current={
                path === href || path.startsWith(href + "/")
                  ? "page"
                  : undefined
              }
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>
        <div
          className="connection"
          title={
            error ||
            (data ? "可用磁盘空间 " + data.free_gib.toFixed(1) + " GiB" : "")
          }
        >
          <i className={error ? "offline" : data ? "online" : ""} />
          {error ? "服务离线" : data ? "本地服务在线" : "连接中"}
          <span className="avatar" aria-hidden="true" />
        </div>
      </div>
    </header>
  );
}
