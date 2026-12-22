import { initializeDotSurfaces } from "./dot-surface.js";

const reduceMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
).matches;

let articleScrollMorphFrame = null;
let articleScrollbarFrame = null;
let articleMathModulePromise = null;

const scrollToHash = (hash) => {
  const target = document.querySelector(hash);

  if (!target) {
    return;
  }

  target.scrollIntoView({
    block: "start",
    behavior: reduceMotion ? "auto" : "smooth",
  });
};

const renderArticleMath = async (root) => {
  const nodes = Array.from(
    root.querySelectorAll(
      ".article-math:not([data-math-rendered]), .article-equation:not([data-math-rendered])",
    ),
  );

  if (nodes.length === 0) {
    return;
  }

  articleMathModulePromise ??= Promise.all([
    import("katex"),
    import("katex/dist/katex.min.css"),
  ]).then(([{ default: katex }]) => katex);

  try {
    const katex = await articleMathModulePromise;

    nodes.forEach((node) => {
      const tex = node.dataset.tex;

      if (!tex) {
        return;
      }

      katex.render(tex, node, {
        displayMode:
          node.dataset.display === "true" ||
          node.classList.contains("article-equation"),
        throwOnError: false,
        strict: "warn",
      });
      node.dataset.mathRendered = "true";
    });
  } catch (error) {
    console.error("Unable to load article math.", error);
  }
};

const setArticleScrollMorphProgress = (morph, progress) => {
  const chatPanel = morph.querySelector("[data-article-morph-chat]");
  const tokenPanel = morph.querySelector("[data-article-morph-tokens]");

  if (!chatPanel || !tokenPanel) {
    return;
  }

  const state = progress > 0.62 ? "tokens" : "chat";

  morph.style.setProperty("--article-token-progress", progress.toFixed(3));
  morph.dataset.morphState = state;
  chatPanel.setAttribute("aria-hidden", String(state === "tokens"));
  tokenPanel.setAttribute("aria-hidden", String(state === "chat"));

  morph
    .querySelectorAll("[data-article-morph-view]")
    .forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.articleMorphView === state),
      );
    });
};

const updateArticleScrollMorphs = () => {
  articleScrollMorphFrame = null;

  document.querySelectorAll("[data-article-scroll-morph]").forEach((morph) => {
    const stage = morph.querySelector(".article-scroll-morph-stage");

    if (!stage) {
      return;
    }

    const morphRect = morph.getBoundingClientRect();
    const morphStart = window.innerHeight * 0.28;
    const morphEnd = window.innerHeight * 0.18;
    const morphRange = Math.max(1, morphStart - morphEnd);
    const progress = reduceMotion
      ? 0
      : Math.min(1, Math.max(0, (morphStart - morphRect.top) / morphRange));

    setArticleScrollMorphProgress(morph, progress);
  });
};

const queueArticleScrollMorphUpdate = () => {
  if (
    articleScrollMorphFrame !== null ||
    !document.querySelector(".article-overlay:not([hidden])")
  ) {
    return;
  }

  articleScrollMorphFrame = window.requestAnimationFrame(updateArticleScrollMorphs);
};

const updateArticleScrollbar = () => {
  articleScrollbarFrame = null;

  document.querySelectorAll(".article-overlay").forEach((overlay) => {
    if (overlay.hidden) {
      return;
    }

    const scrollbarInset = 12;
    const scrollbarHeight = Math.max(1, overlay.clientHeight - scrollbarInset * 2);
    const scrollableHeight = Math.max(0, overlay.scrollHeight - overlay.clientHeight);
    const thumbHeight = Math.max(
      48,
      Math.round((overlay.clientHeight / overlay.scrollHeight) * scrollbarHeight),
    );
    const thumbTravel = Math.max(0, scrollbarHeight - thumbHeight);
    const thumbTop =
      scrollableHeight === 0
        ? 0
        : Math.round((overlay.scrollTop / scrollableHeight) * thumbTravel);

    overlay.style.setProperty(
      "--article-mobile-scrollbar-thumb-height",
      `${thumbHeight}px`,
    );
    overlay.style.setProperty("--article-mobile-scrollbar-top", `${thumbTop}px`);
  });
};

const queueArticleScrollbarUpdate = () => {
  if (articleScrollbarFrame !== null) {
    return;
  }

  articleScrollbarFrame = window.requestAnimationFrame(updateArticleScrollbar);
};

const initializeArticleScrollMorphs = () => {
  updateArticleScrollMorphs();

  document.querySelectorAll("[data-article-morph-view]").forEach((button) => {
    button.addEventListener("click", () => {
      const morph = button.closest("[data-article-scroll-morph]");
      const progress = button.dataset.articleMorphView === "tokens" ? 1 : 0;

      if (morph) {
        setArticleScrollMorphProgress(morph, progress);
      }
    });
  });

  document.querySelectorAll(".article-overlay").forEach((overlay) => {
    overlay.addEventListener("scroll", queueArticleScrollMorphUpdate, {
      passive: true,
    });
    overlay.addEventListener("scroll", queueArticleScrollbarUpdate, {
      passive: true,
    });
  });
};

const articleWindows = [
  {
    hash: "#unaligning-qwen3-8-27b-with-reinforcement-learning",
    openerSelector: '[data-article-open="unaligning-qwen3-8-27b-with-reinforcement-learning"]',
    overlay: document.querySelector('[data-article-overlay="unaligning-qwen3-8-27b-with-reinforcement-learning"]'),
  },
  {
    hash: "#finetuning-qwen3-32b-to-text-like-me",
    openerSelector:
      '[data-article-open="finetuning-qwen3-32b-to-text-like-me"]',
    overlay: document.querySelector(
      '[data-article-overlay="finetuning-qwen3-32b-to-text-like-me"]',
    ),
  },
  {
    hash: "#but-how-does-the-llm-predict-the-next-token",
    openerSelector:
      '[data-article-open="but-how-does-the-llm-predict-the-next-token"]',
    overlay: document.querySelector(
      '[data-article-overlay="but-how-does-the-llm-predict-the-next-token"]',
    ),
  },
  {
    hash: "#the-state-of-competitive-ml",
    openerSelector: '[data-article-open="the-state-of-competitive-ml"]',
    overlay: document.querySelector(
      '[data-article-overlay="the-state-of-competitive-ml"]',
    ),
  },
  {
    hash: "#a-case-for-lacto-vegetarianism",
    openerSelector: '[data-article-open="a-case-for-lacto-vegetarianism"]',
    overlay: document.querySelector(
      '[data-article-overlay="a-case-for-lacto-vegetarianism"]',
    ),
  },
];

const centerAttentionScrolls = (root = document) => {
  root.querySelectorAll(".article-attention-scroll").forEach((scroller) => {
    scroller.scrollLeft = Math.max(
      0,
      (scroller.scrollWidth - scroller.clientWidth) / 2,
    );
  });
};

const hideArticle = () => {
  articleWindows.forEach((articleWindow) => {
    if (articleWindow.overlay) {
      articleWindow.overlay.hidden = true;
    }
  });
  document.documentElement.classList.remove("article-open");
  document.body.classList.remove("article-open");
};

const showArticle = (targetWindow, { updateHash = true } = {}) => {
  if (!targetWindow?.overlay) {
    return;
  }

  articleWindows.forEach((articleWindow) => {
    if (articleWindow.overlay) {
      articleWindow.overlay.hidden = articleWindow !== targetWindow;
    }
  });

  targetWindow.overlay.hidden = false;
  void renderArticleMath(targetWindow.overlay);
  queueArticleScrollMorphUpdate();
  queueArticleScrollbarUpdate();
  window.requestAnimationFrame(() => {
    centerAttentionScrolls(targetWindow.overlay);
    updateArticleScrollbar();
  });
  document.documentElement.classList.add("article-open");
  document.body.classList.add("article-open");

  if (updateHash && window.location.hash !== targetWindow.hash) {
    window.history.pushState(null, "", targetWindow.hash);
  }
};

articleWindows.forEach((articleWindow) => {
  document.querySelectorAll(articleWindow.openerSelector).forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showArticle(articleWindow);

      // "Read next" starts at the top, even if that essay was open before.
      if (link.closest(".article-end")) {
        articleWindow.overlay?.scrollTo({ top: 0, behavior: "instant" });
        articleWindow.overlay
          ?.querySelector(".article-backlink")
          ?.focus({ preventScroll: true });
      }
    });
  });
});

document.querySelectorAll("[data-article-reference]").forEach((link) => {
  link.addEventListener("click", (event) => {
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
  });
});

// The hero's chevron scrolls down to Writing without touching the URL hash,
// which the article overlays use for routing.
document.querySelector(".home-scroll-cue")?.addEventListener("click", (event) => {
  event.preventDefault();
  document
    .getElementById("writing")
    ?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
});

document.querySelectorAll("[data-window-target]").forEach((control) => {
  control.addEventListener("click", (event) => {
    const targetHash = control.getAttribute("data-window-target");

    event.preventDefault();
    hideArticle();
    if (targetHash) {
      window.history.pushState(null, "", targetHash);
      scrollToHash(targetHash);
    }
  });
});

window.addEventListener("popstate", () => {
  const articleWindow = articleWindows.find(
    ({ hash, overlay }) => overlay && hash === window.location.hash,
  );

  if (articleWindow) {
    showArticle(articleWindow, { updateHash: false });
    return;
  }

  hideArticle();
});

const initialArticle = articleWindows.find(
  ({ hash, overlay }) => overlay && hash === window.location.hash,
);

if (initialArticle) {
  showArticle(initialArticle, { updateHash: false });
}

initializeDotSurfaces({ reduceMotion });
initializeArticleScrollMorphs();
window.addEventListener("resize", queueArticleScrollMorphUpdate);
window.addEventListener("resize", queueArticleScrollbarUpdate);
window.addEventListener("scroll", queueArticleScrollMorphUpdate, { passive: true });
window.addEventListener("load", () => {
  updateArticleScrollMorphs();
  updateArticleScrollbar();
  centerAttentionScrolls();
});

// index.html holds the first paint (html.is-loading) so the page appears in
// one go. The layout above has asked for the fonts it uses; once they're in,
// and the parts built above are in place, show everything together.
document.fonts.ready.then(() => {
  document.documentElement.classList.remove("is-loading");
});
