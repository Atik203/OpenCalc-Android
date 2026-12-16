"use client";

import { useState } from "react";
import { brand, githubRepoUrl, headerCta, navLinks } from "@/content/nav";
import { btn, btnPrimary, btnSm, wrap } from "@/lib/styles";

import { DownloadApkLink } from "./ReleaseLinks";
import { DownloadIcon, GitHubIcon, MenuIcon } from "./icons";

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-white/6 bg-[rgba(5,7,12,0.72)] backdrop-blur-[18px] backdrop-saturate-[140%]">
      <div className={`${wrap} flex h-[66px] items-center gap-[18px] [@media(max-width:560px)]:gap-[10px]`}>
        <a
          className="flex flex-none items-center gap-[11px] text-[17px] font-extrabold tracking-[-0.01em]"
          href={brand.homeHref}
          aria-label={brand.homeLabel}
        >
          {/* Plain img: the mark is a fixed-size local PNG */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={brand.icon} alt="" width={34} height={34} className="size-[34px] rounded-[10px]" />
          <span>{brand.name}</span>
          <span className="rounded-full border border-[rgba(122,172,255,0.32)] bg-[rgba(74,140,240,0.14)] px-2 py-[3px] text-[10.5px] font-bold tracking-[0.06em] text-[#9dc0ff] uppercase [@media(max-width:560px)]:hidden">
            {brand.tag}
          </span>
        </a>

        <nav
          className={`ml-auto flex items-center gap-1 ${
            menuOpen ? "[@media(max-width:900px)]:flex" : "[@media(max-width:900px)]:hidden"
          } [@media(max-width:900px)]:absolute [@media(max-width:900px)]:top-[66px] [@media(max-width:900px)]:right-0 [@media(max-width:900px)]:left-0 [@media(max-width:900px)]:m-0 [@media(max-width:900px)]:flex-col [@media(max-width:900px)]:items-stretch [@media(max-width:900px)]:gap-1 [@media(max-width:900px)]:border-b [@media(max-width:900px)]:border-white/8 [@media(max-width:900px)]:bg-[rgba(6,9,15,0.97)] [@media(max-width:900px)]:px-5 [@media(max-width:900px)]:pt-2.5 [@media(max-width:900px)]:pb-4 [@media(max-width:900px)]:backdrop-blur-[18px]`}
          id="nav-links"
          aria-label="Primary"
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className="rounded-[10px] px-3 py-2 text-[13.5px] font-semibold text-[#b6c2d6] transition duration-150 ease-[ease] hover:bg-white/6 hover:text-white [@media(max-width:900px)]:px-3 [@media(max-width:900px)]:py-3 [@media(max-width:900px)]:text-[15px]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex flex-none items-center gap-[9px]">
          <a
            className="grid size-[38px] place-items-center rounded-[11px] border border-line bg-white/4 text-[#d7e1f0] transition duration-150 ease-[ease] hover:border-line-strong hover:bg-white/10 active:scale-95"
            href={githubRepoUrl}
            target="_blank"
            rel="noopener"
            aria-label={headerCta.githubLabel}
            title={headerCta.githubLabel}
          >
            <GitHubIcon size={18} />
          </a>

          <DownloadApkLink className={`${btn} ${btnPrimary} ${btnSm}`}>
            <DownloadIcon size={15} />
            <span>
              {headerCta.label}{" "}
              <span className="[@media(max-width:900px)]:hidden">{headerCta.labelAccent}</span>
            </span>
          </DownloadApkLink>

          <button
            className="hidden size-[38px] cursor-pointer place-items-center rounded-[11px] border border-line bg-white/4 text-[#d7e1f0] [@media(max-width:900px)]:grid"
            id="menu-btn"
            type="button"
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            aria-controls="nav-links"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MenuIcon size={18} />
          </button>
        </div>
      </div>
    </header>
  );
}
