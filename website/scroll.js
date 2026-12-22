(() => {
  const progress = document.getElementById("scrollProgress");
  const header = document.getElementById("siteHeader");
  const ruler = document.getElementById("pageRuler");
  const rulerTicks = document.getElementById("rulerTicks");
  const rulerMarker = document.getElementById("rulerMarker");
  const rulerHoverLine = document.getElementById("rulerHoverLine");
  const rulerPct = document.getElementById("rulerPct");
  const kineticRail = document.getElementById("kineticRail");
  const gutterParticles = document.getElementById("gutterParticles");

  // 1. Subtle Left-Edge Ambient Gutter Particles
  if (gutterParticles) {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 14; i++) {
      const dot = document.createElement("span");
      dot.className = "g-dot";
      const size = (2 + (i % 3) * 1.2).toFixed(1);
      dot.style.width = `${size}px`;
      dot.style.height = `${size}px`;
      dot.style.left = `${8 + (i * 19) % 30}px`;
      dot.style.setProperty("--dx", `${(i % 2 === 0 ? 1 : -1) * (4 + (i % 6))}px`);
      dot.style.setProperty("--op", (0.2 + (i % 4) * 0.08).toFixed(2));
      dot.style.animationDuration = `${12 + (i % 7) * 3}s`;
      dot.style.animationDelay = `-${(i * 2.1).toFixed(1)}s`;
      frag.appendChild(dot);
    }
    gutterParticles.appendChild(frag);
  }

  // 2. Numbered Right-Edge Ruler Ticks (0 .. 100)
  const tickEls = [];
  if (rulerTicks) {
    const frag = document.createDocumentFragment();
    const totalTicks = 40;
    for (let i = 0; i <= totalTicks; i++) {
      const row = document.createElement("div");
      row.className = "r-tick-row";
      const isMajor = i % 4 === 0;
      let num = null;
      if (isMajor && i < totalTicks) {
        num = document.createElement("span");
        num.className = "r-num";
        num.textContent = String(Math.round((i / totalTicks) * 100));
        row.appendChild(num);
      }
      const tick = document.createElement("div");
      tick.className = isMajor ? "r-tick major" : "r-tick";
      row.appendChild(tick);
      frag.appendChild(row);
      tickEls.push({ row, tick, num, centerY: 0 });
    }
    rulerTicks.appendChild(frag);
  }

  // 3. Kinetic Letter-by-Letter Rotating Section Rail
  const sectionDefs = [
    { id: "hero", label: "MAILPULSE" },
    { id: "familiar", label: "OVERVIEW" },
    { id: "screenshots", label: "GALLERY" },
    { id: "architecture", label: "ARCHITECTURE" },
    { id: "developer", label: "DEVELOPER" }
  ]
    .map((def) => ({ ...def, el: document.getElementById(def.id), top: 0 }))
    .filter((d) => d.el);

  const labelNodes = sectionDefs.map((def) => {
    const wrap = document.createElement("div");
    wrap.className = "kinetic-label muted";
    const chars = [...def.label].map((ch) => {
      const span = document.createElement("span");
      span.className = "k-ch";
      span.textContent = ch;
      wrap.appendChild(span);
      return span;
    });
    const hit = document.createElement("button");
    hit.type = "button";
    hit.className = "k-hit";
    hit.setAttribute("aria-label", `Jump to ${def.label}`);
    hit.style.width = `${def.label.length * 10 + 18}px`;
    hit.addEventListener("click", () => {
      def.el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    wrap.appendChild(hit);
    if (kineticRail) kineticRail.appendChild(wrap);
    return { def, wrap, chars, hit, lastActive: null, lastHitTop: -1, lastOpacity: "" };
  });

  // Cached geometry — zero layout reads inside rAF or mousemove
  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let docH = 0;
  let trackH = 0;
  let trackTop = 0;

  const measureAll = () => {
    vw = window.innerWidth;
    vh = window.innerHeight;
    docH = Math.max(0, document.documentElement.scrollHeight - vh);
    for (let i = 0; i < sectionDefs.length; i++) {
      sectionDefs[i].top = sectionDefs[i].el.offsetTop;
    }
    if (rulerTicks) {
      const rect = rulerTicks.getBoundingClientRect();
      trackTop = rect.top;
      trackH = Math.max(0, rect.height - 2);
      for (let i = 0; i < tickEls.length; i++) {
        const rr = tickEls[i].row.getBoundingClientRect();
        tickEls[i].centerY = rr.top + rr.height * 0.5;
      }
    }
  };

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - (1 - t) * (1 - t) * (1 - t);

  let targetScrollY = window.scrollY;
  let currentScrollY = window.scrollY;
  let hoveringRuler = false;
  let lastActiveIdx = -1;
  let lastPctText = "";
  let lastScrolled = null;
  let rafId = null;
  let lastTs = 0;

  const schedule = () => {
    if (!rafId) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  const renderKineticLabels = (scrollY) => {
    if (!kineticRail || labelNodes.length === 0 || vw < 1240) return;

    const rightEdgeX = vw - 86;
    const railX = vw - 76;
    const topBaseY = 124;
    const bottomBaseY = vh - 30;
    const probeY = scrollY + vh * 0.34;

    let activeIdx = 0;
    for (let i = 0; i < sectionDefs.length; i++) {
      if (sectionDefs[i].top <= probeY) activeIdx = i;
    }

    let passedCount = 0;
    let upcomingCount = 0;
    for (let i = activeIdx + 1; i < labelNodes.length; i++) upcomingCount++;
    let upcomingSeen = 0;

    for (let idx = 0; idx < labelNodes.length; idx++) {
      const node = labelNodes[idx];
      const secTop = node.def.top;
      const isPassed = idx < activeIdx;
      const isActive = idx === activeIdx;

      if (node.lastActive !== isActive) {
        node.lastActive = isActive;
        node.wrap.classList.toggle("active", isActive);
        node.wrap.classList.toggle("muted", !isActive);
      }

      const distStart = secTop - vh * 0.85;
      const distEnd = secTop - vh * 0.15;
      let t = idx === 0 || isPassed ? 1 : clamp01((scrollY - distStart) / Math.max(1, distEnd - distStart));

      const scale = isActive ? 1.0 : 0.48;
      const spacing = isActive ? 13 : 6.6;
      const n = node.chars.length;

      let targetRowY = topBaseY;
      if (hoveringRuler && docH > 0) {
        targetRowY = 92 + clamp01(secTop / docH) * (vh - 144);
      } else if (isPassed) {
        targetRowY = topBaseY + passedCount * 16;
        passedCount++;
      } else if (isActive) {
        targetRowY = topBaseY + passedCount * 16 + (passedCount > 0 ? 12 : 0);
      } else {
        targetRowY = bottomBaseY - (upcomingCount - 1 - upcomingSeen) * 16;
        upcomingSeen++;
      }

      const hitTop = Math.round(targetRowY - 76);
      if (node.lastHitTop !== hitTop) {
        node.lastHitTop = hitTop;
        node.hit.style.top = `${hitTop}px`;
      }

      const targetOpacity = isActive || hoveringRuler ? "1" : "0.62";
      const updateOp = node.lastOpacity !== targetOpacity;
      node.lastOpacity = targetOpacity;

      for (let ci = 0; ci < n; ci++) {
        const ch = node.chars[ci];
        const stagger = n > 1 ? (ci / (n - 1)) * 0.4 : 0;
        const lt = hoveringRuler ? 1 : easeOutCubic(clamp01((t - stagger) / (1 - stagger + 0.001)));

        const startX = rightEdgeX - (n - 1 - ci) * 6.6;
        const endX = rightEdgeX - (n - 1 - ci) * spacing;
        let x = lerp(startX, endX, lt);
        let y = targetRowY;
        let rot = 0;

        if (!hoveringRuler && lt > 0.02 && lt < 0.98) {
          const arc = Math.sin(lt * Math.PI);
          x = lerp(x, railX, arc * 0.85);
          y = lerp(targetRowY, targetRowY - arc * 18, arc);
          rot = -90 * arc;
        }

        const chScale = hoveringRuler ? 0.52 : lerp(0.48, scale, lt);
        if (updateOp) ch.style.opacity = targetOpacity;
        ch.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) rotate(${rot.toFixed(1)}deg) scale(${chScale.toFixed(3)})`;
      }
    }

    lastActiveIdx = activeIdx;
  };

  const renderFrame = (now) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    // Frame-rate-independent exponential smoothing (silky at 60Hz/120Hz/144Hz)
    const smoothFactor = 1 - Math.exp(-dt * 12);
    const diff = targetScrollY - currentScrollY;
    currentScrollY = Math.abs(diff) < 0.25 ? targetScrollY : currentScrollY + diff * smoothFactor;

    const pct = docH > 0 ? clamp01(currentScrollY / docH) : 0;

    if (progress) {
      progress.style.transform = `scaleX(${pct.toFixed(4)})`;
    }
    const isScrolled = currentScrollY > 12;
    if (header && lastScrolled !== isScrolled) {
      lastScrolled = isScrolled;
      header.classList.toggle("scrolled", isScrolled);
    }
    if (rulerMarker) {
      rulerMarker.style.transform = `translate3d(0,${(pct * trackH).toFixed(1)}px,0)`;
    }
    const pctText = `${String(Math.round(pct * 100)).padStart(3, "0")}%`;
    if (rulerPct && lastPctText !== pctText) {
      lastPctText = pctText;
      rulerPct.textContent = pctText;
    }

    renderKineticLabels(currentScrollY);

    if (Math.abs(targetScrollY - currentScrollY) >= 0.25) {
      rafId = requestAnimationFrame(renderFrame);
    } else {
      rafId = null;
    }
  };

  // Init & resize measurements
  measureAll();
  renderKineticLabels(currentScrollY);
  schedule();

  window.addEventListener("scroll", () => {
    targetScrollY = window.scrollY;
    schedule();
  }, { passive: true });

  window.addEventListener("resize", () => {
    measureAll();
    targetScrollY = window.scrollY;
    schedule();
  }, { passive: true });

  window.addEventListener("load", () => {
    measureAll();
    schedule();
  });

  // Zero-layout-read ruler hover magnification + click jump
  if (ruler && rulerTicks) {
    ruler.addEventListener("mouseenter", () => {
      hoveringRuler = true;
      measureAll();
      schedule();
    });
    ruler.addEventListener("mouseleave", () => {
      hoveringRuler = false;
      for (let i = 0; i < tickEls.length; i++) {
        tickEls[i].tick.style.transform = "";
        tickEls[i].tick.style.background = "";
        if (tickEls[i].num) tickEls[i].num.style.opacity = "";
      }
      schedule();
    });
    ruler.addEventListener("mousemove", (e) => {
      if (rulerHoverLine) {
        const y = Math.max(0, Math.min(trackH, e.clientY - trackTop));
        rulerHoverLine.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`;
      }
      for (let i = 0; i < tickEls.length; i++) {
        const t = tickEls[i];
        const boost = Math.max(0, 1 - Math.abs(e.clientY - t.centerY) / 72);
        t.tick.style.transform = boost > 0.02 ? `scaleX(${(1 + boost * 0.95).toFixed(2)})` : "";
        t.tick.style.background = boost > 0.28 ? "#0b0f19" : "";
        if (t.num) t.num.style.opacity = (0.62 + boost * 0.38).toFixed(2);
      }
    });
    ruler.addEventListener("click", (e) => {
      const ratio = clamp01((e.clientY - trackTop) / Math.max(1, trackH));
      window.scrollTo({ top: ratio * docH, behavior: "smooth" });
    });
  }

  // Smooth blur + upward translate3d + opacity reveal choreography
  const reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.05, rootMargin: "0px 0px -20px 0px" }
    );
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("visible"));
  }
})();
