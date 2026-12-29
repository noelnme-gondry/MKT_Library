"use client";

import Link from "next/link";

function revealPractice() {
  const previous = document.activeElement;
  requestAnimationFrame(() => {
    if (document.activeElement !== previous && document.activeElement !== document.body) return;
    const section = document.getElementById("blog-practice");
    if (!section) return;
    section.focus({ preventScroll: true });
    section.scrollIntoView({ block: "start", behavior: "instant" });
    // A tall article chart can leave the first Tab stop just below the fold.
    const first = section.querySelector('button[data-placement="article_inline"], input[type="number"]');
    if (first) {
      const overflow = first.getBoundingClientRect().bottom + 16 - window.innerHeight;
      if (overflow > 0) window.scrollBy({ top: Math.ceil(overflow), behavior: "instant" });
    }
  });
}

// Keep the fragment in the app router's history so Back from a tool
// restores the article. The section owns the next Tab, including calculators.
export default function BlogPracticeLink({ children, className, onClick }) {
  return <Link href="#blog-practice" prefetch={false} scroll={false} onNavigate={revealPractice}
    className={className} onClick={onClick}>{children}</Link>;
}
