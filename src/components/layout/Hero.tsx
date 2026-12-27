import { Music2, Music4, Sparkle } from "lucide-react";
import styles from "./Hero.module.css";

export function Hero({
  title,
  caption,
  subtitle,
  large = false,
  artwork,
}: {
  title: string;
  caption: string;
  subtitle: string;
  large?: boolean;
  artwork?: "brass" | "riverside";
}) {
  return (
    <section className={"banner" + (large ? " banner-main" : "")}>
      <div
        className={artwork ? "banner-art " + styles[artwork] : "banner-art"}
        aria-hidden
      />
      <svg className="staff" viewBox="0 0 680 180" fill="none" aria-hidden>
        {[0, 1, 2, 3, 4].map((n) => (
          <path
            key={n}
            d="M-100 20 C90 180 280 150 455 80 S650 -10 750 75"
            transform={"translate(0 " + n * 7 + ")"}
            stroke="currentColor"
            strokeWidth="1.2"
          />
        ))}
      </svg>
      <div className="banner-copy">
        <div className="kicker">
          <i />
          {caption}
        </div>
        <h1>
          {title}
          <Music4 size="0.72em" strokeWidth="2.4" />
        </h1>
        <p>{subtitle}</p>
      </div>
      <Sparkle
        className="spark s1"
        fill="currentColor"
        size={20}
        strokeWidth={0}
      />
      <Sparkle
        className="spark s2"
        fill="currentColor"
        size={11}
        strokeWidth={0}
      />
      <Music2 className="spark s3" size={23} />
    </section>
  );
}
