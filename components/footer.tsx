/**
 * Footer bileşeni — arayüz diline göre telif, portfolyo ve Hakkında linklerini gösterir.
 */

"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang } from "@/lib/lang-context";
import { getMessages } from "@/lib/i18n";
import { ExternalLink, Info } from "lucide-react";

export function Footer() {
  const { uiLang } = useLang();
  const t = getMessages(uiLang);
  const pathname = usePathname();

  const handleAboutClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (pathname === "/settings") {
      e.preventDefault();
      const target = document.getElementById("about");
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        window.history.replaceState(null, "", "#about");
      }
    }
  };

  return (
    <footer className="footer" id="app-footer">
      <div className="footer-content">
        <p className="footer-tagline">{t.footerText}</p>
        <p className="footer-copyright">{t.footerTextExtra}</p>
        <div className="footer-links">
          <a
            href="https://nwexy.netlify.app"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-portfolio-link"
            id="footer-portfolio-link"
          >
            <span>{t.footerPortfolio}</span>
            <ExternalLink size={16} className="footer-link-icon" aria-hidden="true" />
          </a>
          <Link
            href="/settings#about"
            scroll={false}
            onClick={handleAboutClick}
            className="footer-about-link"
            id="footer-about-link"
          >
            <Info size={15} className="footer-about-icon" aria-hidden="true" />
            <span>{t.about}</span>
          </Link>
        </div>
      </div>
    </footer>
  );
}

