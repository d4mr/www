// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import expressiveCode from "astro-expressive-code";
import { pluginLineNumbers } from "@expressive-code/plugin-line-numbers";
import { pluginLanguageLabel } from "./src/plugins/expressive-code-language-label";
import icon from "astro-icon";
import pagefind from "astro-pagefind";
import { remarkReadingTime } from "./remark-reading-time.mjs";
import rehypeExternalLinks from "rehype-external-links";
import react from "@astrojs/react";
import { readdirSync, readFileSync } from "node:fs";

// When each post last changed, for the sitemap.
const postDates = Object.fromEntries(
  readdirSync("./src/content/post").map((file) => {
    const front = readFileSync(`./src/content/post/${file}`, "utf8").split("---")[1] ?? "";
    const date = front.match(/^updatedDate:\s*"?([\d-]+)/m) ?? front.match(/^publishDate:\s*"?([\d-]+)/m);
    return [`https://d4mr.com/posts/${file.replace(/\.mdx?$/, "")}/`, date?.[1]];
  }),
);

// https://astro.build/config
export default defineConfig({
  trailingSlash: "always",
  site: "https://d4mr.com", // Update with your actual domain
  integrations: [
    react(),
    expressiveCode({
      plugins: [pluginLineNumbers(), pluginLanguageLabel()],
      themes: ["vitesse-dark", "vitesse-light"],
      themeCssSelector: (theme) => `[data-theme="${theme.type}"]`,
      defaultProps: {
        showLineNumbers: true,
      },
      styleOverrides: {
        borderRadius: "0.5rem",
        borderWidth: "1px",
        codePaddingInline: "1rem",
        codePaddingBlock: "0.875rem",
        codeFontFamily: "var(--font-mono)",
        codeFontSize: "0.8125rem",
        codeLineHeight: "1.65",
        uiFontFamily: "var(--font-mono)",
        uiFontSize: "0.6875rem",
        lineNumbers: {
          foreground: "#6e6e6e50",
        },
        frames: {
          shadowColor: "transparent",
          frameBoxShadowCssValue: "none",
          editorTabBarBackground: "transparent",
          editorActiveTabBackground: "transparent",
          editorActiveTabIndicatorTopColor: "transparent",
          editorActiveTabIndicatorBottomColor: "#6e6e6e30",
          terminalBackground: "var(--bg-paper)",
          terminalTitlebarBackground: "transparent",
          terminalTitlebarBorderBottomColor: "#6e6e6e30",
        },
      },
    }),
    mdx(),
    sitemap({
      // Tag pages only repeat what the posts and the writing page already say.
      filter: (page) => !page.includes("/tags/"),
      serialize: (item) => (postDates[item.url] ? { ...item, lastmod: new Date(postDates[item.url]).toISOString() } : item),
    }),
    icon(),
    pagefind(),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  markdown: {
    remarkPlugins: [remarkReadingTime],
    rehypePlugins: [
      [rehypeExternalLinks, { target: "_blank", rel: ["noopener", "noreferrer"] }],
    ],
  },
  prefetch: {
    prefetchAll: true,
    defaultStrategy: "viewport",
  },
});
