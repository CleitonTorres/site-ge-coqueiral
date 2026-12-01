"use client";

import { Fragment } from "react";
import Script from "next/script";
import styles from "./reels.module.css";

interface InstagramReelProps {
  url: string;
  showCaption?: boolean;
}

interface InstagramEmbedWindow extends Window {
  instgrm?: {
    Embeds: {
      process: () => void;
    };
  };
}

function getReelPermalink(url: string) {
  let parsedUrl: URL;

  try {
    parsedUrl = new URL(url);
  } catch {
    return null;
  }

  const { origin, pathname } = parsedUrl;
  if (origin !== "https://www.instagram.com" && origin !== "https://instagram.com") {
    return null;
  }

  const reelId = pathname.match(/^\/reels?\/([A-Za-z0-9_-]+)\/?$/)?.[1];
  return reelId ? `https://www.instagram.com/reel/${reelId}/` : null;
}

function processInstagramEmbeds() {
  (window as InstagramEmbedWindow).instgrm?.Embeds.process();
}

export function InstagramReel({ url, showCaption = true }: InstagramReelProps) {
  const permalink = getReelPermalink(url);
  if (!permalink) return null;

  return (
    <Fragment key={`${permalink}:${showCaption}`}>
      {/* Instagram replaces the blockquote. This wrapper keeps that DOM change isolated. */}
      <div className={styles.reel}>
        <blockquote
          className={`instagram-media ${styles.placeholder}`}
          data-instgrm-permalink={permalink}
          data-instgrm-captioned={showCaption ? "" : undefined}
          data-instgrm-version="14"
        >
          <a href={permalink} target="_blank" rel="noopener noreferrer">
            Assistir ao Reel no Instagram
          </a>
        </blockquote>
      </div>
      <Script
        id="instagram-embed"
        src="https://www.instagram.com/embed.js"
        strategy="lazyOnload"
        onReady={processInstagramEmbeds}
      />
    </Fragment>
  );
}
