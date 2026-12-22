// The site's backdrop: the 20px dot grid swells into the valleys of a loss
// surface. In the hero, faint rings sink slowly towards each minimum. Further
// down the page and beside the essays the valleys are softer and stand still.

const spacing = 20;
const fullCircle = Math.PI * 2;
const growSeconds = 1.8;
// The rings move slowly enough that more frames would only cost battery.
const frameMs = 1000 / 30;

const flatRadius = 1;
const flatOpacity = 0.13;
// How much a dot can grow: with the depth of its valley, and with the rings.
const depthGrowth = 3.7;
const ringGrowth = 1.2;
// The share of the hero's swelling and brightness used elsewhere, so the
// surface stays in the background beside things to read.
const besideCards = 0.42;
const besideFooter = 0.7;
const besideEssays = 0.6;
// The essay surface repeats down the page. As a multiple of the grid, it keeps
// the dots in line. Matches the background size of .article-overlay.
const essayTile = 1200;

// Each hero valley: center (as a share of the hero), width and depth.
const desktopValleys = [
  [0.76, 0.56, 0.2, 1],
  [0.6, 0.14, 0.12, 0.55],
  [0.93, 0.2, 0.12, 0.6],
  [0.52, 0.88, 0.13, 0.36],
  [0.12, 0.92, 0.12, 0.45],
];
const phoneValleys = [
  [0.7, 0.16, 0.2, 1],
  [0.25, 0.84, 0.17, 0.55],
  [0.85, 0.8, 0.14, 0.2],
];

const clamp = (value) => Math.min(1, Math.max(0, value));
const smoothstep = (from, to, value) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

// Valleys here are { x, y, spreadX, spreadY, strength } in pixels, with an
// optional spreadBelow for a longer slope on the lower side.
const depthAt = (valleys, x, y) =>
  clamp(
    valleys.reduce(
      (depth, { x: centerX, y: centerY, spreadX, spreadY, spreadBelow = spreadY, strength }) => {
        const dx = (x - centerX) / spreadX;
        const dy = (y - centerY) / (y > centerY ? spreadBelow : spreadY);
        return depth + strength * Math.exp(-(dx ** 2 + dy ** 2) / 2);
      },
      -0.035 * Math.sin(x / 61) * Math.cos(y / 47),
    ),
  );

// Boxes around text that push the surface flat, measured from `origin`.
const measureClearings = (selector, inner, outer, origin) =>
  Array.from(document.querySelectorAll(selector), (element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const box = range.getBoundingClientRect();
    return {
      left: box.left - origin.left,
      right: box.right - origin.left,
      top: box.top - origin.top,
      bottom: box.bottom - origin.top,
      inner,
      outer,
    };
  });

// 0 on the words, 1 well clear of them.
const clearanceAt = (clearings, x, y) =>
  clearings.reduce((least, box) => {
    const dx = Math.max(box.left - x, 0, x - box.right);
    const dy = Math.max(box.top - y, 0, y - box.bottom);
    return Math.min(least, smoothstep(box.inner, box.outer, Math.hypot(dx, dy)));
  }, 1);

// Every grid dot from `top` to `bottom`. `liftAt` scales the swelling, 0 to 1.
const layOutDots = ({ width, top = 0, bottom, valleys, liftAt }) => {
  const flat = [];
  const raised = [];

  for (
    let y = Math.ceil((top - spacing / 2) / spacing) * spacing + spacing / 2;
    y < bottom;
    y += spacing
  ) {
    for (let x = spacing / 2; x < width; x += spacing) {
      const depth = depthAt(valleys, x, y);
      const lift = depth > 0 ? liftAt(x, y) : 0;
      const swell = depthGrowth * depth ** 1.25 * lift;
      const ring = ringGrowth * smoothstep(0.04, 0.3, depth) * lift;

      if (swell + ring < 0.02) {
        flat.push({ x, y });
      } else {
        const glow = (0.1 + 0.5 * depth) * smoothstep(0.02, 0.35, depth) * lift;
        raised.push({ x, y, swell, ring, glow, phase: depth * 34 });
      }
    }
  }

  return { flat, raised };
};

const drawDots = (context, { flat, raised }, { grow = 1, shift = 0 } = {}) => {
  context.globalAlpha = flatOpacity;
  context.beginPath();
  flat.forEach(({ x, y }) => {
    context.moveTo(x + flatRadius, y);
    context.arc(x, y, flatRadius, 0, fullCircle);
  });
  context.fill();

  raised.forEach(({ x, y, swell, ring, glow, phase }) => {
    const wave = 0.5 + 0.5 * Math.cos(phase - shift);

    context.globalAlpha = flatOpacity + glow * grow;
    context.beginPath();
    context.arc(x, y, flatRadius + (swell + ring * wave) * grow, 0, fullCircle);
    context.fill();
  });
};

const paperColor = () =>
  getComputedStyle(document.documentElement).getPropertyValue("--paper").trim();

// Sizes a canvas for sharp dots and returns its context, ready to draw.
const prepareCanvas = (canvas, width, height) => {
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  const context = canvas.getContext("2d");

  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.fillStyle = paperColor();
  return context;
};

const addCanvas = (parent, className) => {
  const canvas = document.createElement("canvas");
  canvas.className = `dot-surface ${className}`;
  parent.append(canvas);
  return canvas;
};

// The hero's surface runs on behind the first card, so it thins out gradually.
// It ends between two rows of dots, where the page's surface takes over.
const heroTail = 240;
const heroSurfaceEnd = (hero) =>
  Math.ceil((hero.offsetHeight + heroTail) / spacing) * spacing;

const initializeHeroSurface = (background, hero, reduceMotion) => {
  const canvas = addCanvas(background, "dot-surface-hero");
  let context = null;
  let dots = null;
  let width = 0;
  let end = 0;
  let seconds = 0;
  let lastFrame = null;
  let frame = null;
  let onScreen = true;

  const draw = () => {
    context.clearRect(0, 0, width, end);
    drawDots(context, dots, {
      grow: reduceMotion ? 1 : 1 - (1 - clamp(seconds / growSeconds)) ** 3,
      shift: seconds * 0.5,
    });
  };

  const refresh = () => {
    width = hero.offsetWidth;
    end = heroSurfaceEnd(hero);
    canvas.style.height = `${end}px`;
    context = prepareCanvas(canvas, width, end);

    const height = hero.offsetHeight;

    const origin = canvas.getBoundingClientRect();
    // Text keeps a wide clearing, the chevron a small one.
    const clearings = [
      ...measureClearings(".intro h1 > span, .intro-tagline, .nav-links", 8, 70, origin),
      ...measureClearings(".home-scroll-cue", 0, 80, origin),
      ...measureClearings(".writing-category-title", 10, 46, origin),
    ];
    const scale = Math.max(width, height * 1.2) * 0.62;

    dots = layOutDots({
      width,
      bottom: end,
      valleys: (width < 760 ? phoneValleys : desktopValleys).map(([x, y, spread, strength]) => ({
        x: x * width,
        y: y * height,
        spreadX: spread * scale,
        spreadY: (spread * scale) / 1.25,
        // The lowest valleys trail off past the hero, beside the first card.
        spreadBelow: ((spread * scale) / 1.25) * (y > 0.75 ? 1.8 : 1),
        strength,
      })),
      // Settles into the plain grid beside the first card.
      liftAt: (x, y) => clearanceAt(clearings, x, y) * smoothstep(20 - heroTail, 300, height - y),
    });
    draw();
  };

  const tick = (now) => {
    frame = window.requestAnimationFrame(tick);

    if (lastFrame !== null && now - lastFrame < frameMs - 4) {
      return;
    }

    // Capped, so the rings resume where they stopped after a pause.
    seconds += lastFrame === null ? 0 : Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    draw();
  };

  // Only runs while the hero can be seen.
  const updateRunning = () => {
    const { classList } = document.documentElement;
    const shouldRun =
      !reduceMotion &&
      onScreen &&
      !classList.contains("is-loading") &&
      !classList.contains("article-open");

    if (shouldRun && frame === null) {
      lastFrame = null;
      frame = window.requestAnimationFrame(tick);
    } else if (!shouldRun && frame !== null) {
      window.cancelAnimationFrame(frame);
      frame = null;
    }
  };

  // Fires once on observe, which does the first layout.
  new ResizeObserver(refresh).observe(hero);
  document.fonts.ready.then(refresh);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    updateRunning();
  }).observe(canvas);
  new MutationObserver(updateRunning).observe(document.documentElement, {
    attributeFilter: ["class"],
  });
};

// Below the hero: valleys alternate between the side margins, where there is
// room for them, and a deeper one closes the page beside the footer.
const initializePageSurface = (background, hero) => {
  const canvas = addCanvas(background, "dot-surface-page");
  const cards = document.querySelector(".writing-library");

  const refresh = () => {
    const width = background.offsetWidth;
    const pageHeight = background.offsetHeight;
    const heroEnd = heroSurfaceEnd(hero);
    const cardsBottom = cards
      ? cards.getBoundingClientRect().bottom - background.getBoundingClientRect().top
      : pageHeight;
    const margin = cards ? (width - cards.offsetWidth) / 2 : 0;
    const hasMargins = margin >= 90;
    const top = hasMargins ? heroEnd : Math.max(heroEnd, pageHeight - 420);
    const valleys = [
      {
        x: width * (hasMargins ? 0.86 : 0.8),
        y: pageHeight + 10,
        spreadX: hasMargins ? width * 0.2 : width * 0.3,
        spreadY: 130,
        strength: 0.85,
      },
    ];

    if (hasMargins) {
      let onRight = true;

      for (let y = heroEnd + 220; y < pageHeight - 250; y += 560) {
        const inset = margin * 0.24;
        valleys.push({
          x: onRight ? width - inset : inset,
          y,
          spreadX: Math.min(220, margin * 0.44),
          spreadY: 190,
          strength: 0.62,
        });
        onRight = !onRight;
      }
    }

    canvas.style.top = `${top}px`;
    canvas.style.height = `${pageHeight - top}px`;

    const context = prepareCanvas(canvas, width, pageHeight - top);
    const clearings = measureClearings(
      ".writing-category-title, .site-footer p",
      10,
      46,
      background.getBoundingClientRect(),
    );

    context.translate(0, -top);
    drawDots(
      context,
      layOutDots({
        width,
        top,
        bottom: pageHeight,
        valleys,
        liftAt: (x, y) =>
          clearanceAt(clearings, x, y) *
          smoothstep(0, 130, y - top) *
          (besideCards +
            (besideFooter - besideCards) * smoothstep(cardsBottom - 40, pageHeight, y)),
      }),
    );
  };

  new ResizeObserver(refresh).observe(background);
  document.fonts.ready.then(refresh);
};

// Beside the essays: one faint valley in each margin, as a background image
// that styles.css places behind the text's black column.
const initializeEssaySurface = () => {
  const rootStyle = document.documentElement.style;
  const canvas = document.createElement("canvas");
  let drawn = 0;
  let imageUrl = null;
  let timer = null;

  const refresh = () => {
    const width = window.innerWidth;

    if (drawn === width) {
      return;
    }

    drawn = width;

    // Narrower screens have no margins to fill.
    if (width < 900) {
      rootStyle.removeProperty("--essay-surface");
      return;
    }

    const { raised } = layOutDots({
      width,
      bottom: essayTile,
      valleys: [
        { x: width * 0.98, y: essayTile * 0.28, spreadX: 150, spreadY: 190, strength: 0.7 },
        { x: width * 0.02, y: essayTile * 0.74, spreadX: 150, spreadY: 170, strength: 0.65 },
      ],
      liftAt: () => besideEssays,
    });

    drawDots(prepareCanvas(canvas, width, essayTile), { flat: [], raised });
    canvas.toBlob((blob) => {
      if (!blob) {
        return;
      }

      const previousUrl = imageUrl;
      imageUrl = URL.createObjectURL(blob);
      rootStyle.setProperty("--essay-surface", `url("${imageUrl}")`);

      if (previousUrl) {
        URL.revokeObjectURL(previousUrl);
      }
    });
  };

  refresh();
  window.addEventListener("resize", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(refresh, 150);
  });
};

export const initializeDotSurfaces = ({ reduceMotion }) => {
  const background = document.querySelector("#site-background");
  const hero = document.querySelector(".home");

  if (!background || !hero) {
    return;
  }

  initializeHeroSurface(background, hero, reduceMotion);
  initializePageSurface(background, hero);
  initializeEssaySurface();
};
