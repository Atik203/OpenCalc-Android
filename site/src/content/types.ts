export type FeatureIconName =
  | "haptic"
  | "gear"
  | "fullscreen"
  | "bars"
  | "download"
  | "keyboard"
  | "history"
  | "sun"
  | "grid"
  | "export"
  | "widget"
  | "shield"
  | "back";

export type PillIconName = "globe" | "github" | "external";

export interface NavLink {
  href: string;
  label: string;
}

export interface Stat {
  value: string;
  label: string;
}

export interface HeroChip {
  icon: "haptic" | "gear" | "update";
  title: string;
  detail: string;
}

export interface Screenshot {
  src: string;
  alt: string;
  model: string;
  finish: string;
}

export interface TourCard {
  version: string;
  title: string;
  body: string;
  where: string;
  image: string;
  alt: string;
  openLabel: string;
  gold?: boolean;
}

export interface Feature {
  icon: FeatureIconName;
  title: string;
  body: string;
  gold?: boolean;
}

export interface CompareRow {
  label: string;
  web: string;
  app: string;
}

export interface CreditLink {
  label: string;
  href: string;
  icon: PillIconName;
}

export interface Credit {
  tag: string;
  title: string;
  body: string;
  links: CreditLink[];
}

export interface InstallStep {
  number: number;
  title: string;
  body: string;
}
