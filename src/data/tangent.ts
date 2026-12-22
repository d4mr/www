import type { ImageMetadata } from "astro";
import nightly from "../assets/projects/tangent/post-nightly.jpg";
import launch from "../assets/projects/tangent/post-launch.jpg";
import july from "../assets/projects/tangent/post-july.jpg";

export const tangentLinks = {
  site: "https://tangent.place",
  download: "https://tangent.place/download/",
  film: "https://x.com/earth_ish/status/2135152049323151531",
};

/** Screen captures of the shipping app, served from public/tangent. */
export const scenes = [
  { file: "accounts", label: "Spaces", detail: "Each space gets its own profile and sign-ins, and you swipe between them in the same window." },
  { file: "link", label: "Peek", detail: "Preview a link right over your current page, then close it or keep it." },
  { file: "prints", label: "Split view", detail: "Drop one tab onto another to put them side by side, up to four in a split." },
  { file: "command", label: "Command bar", detail: "Hit ⌘T to search pages, settings, and open tabs across all your spaces." },
  { file: "color", label: "Themes", detail: "Every space can have its own colour, texture, and glass." },
];

export interface TangentPost {
  url: string;
  date: string;
  poster: ImageMetadata;
  length: string;
  /** Verbatim excerpt of the post. */
  text: string;
}

export const posts: TangentPost[] = [
  {
    url: "https://x.com/earth_ish/status/2135210494369865828",
    date: "22 Dec 2026",
    poster: nightly,
    length: "0:11",
    text: "tangent nightly is out for download now. there are many arc clones, but this one is mine :)",
  },
  {
    url: "https://x.com/earth_ish/status/2135152049323151531",
    date: "22 Dec 2026",
    poster: launch,
    length: "1:36",
    text: "arc dies today. I started building the browser of my dreams to replace it",
  },
  {
    url: "https://x.com/earth_ish/status/2078500778013257736",
    date: "18 Jul 2026",
    poster: july,
    length: "0:43",
    text: "we all mourned the loss of Arc. so I built Tangent",
  },
];
