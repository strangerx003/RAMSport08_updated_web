(() => {
  "use strict";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  /* App links: one place to change the workspace URL when the site is deployed. */
  const appUrlMeta = document.querySelector('meta[name="ramsport-app-url"]');
  if (appUrlMeta && appUrlMeta.content) {
    $$("[data-app-link]").forEach((link) => { link.href = appUrlMeta.content; });
  }

  /* Reading progress and header state. */
  const progress = $("[data-progress]");
  const header = $("[data-header]");
  const setScrollState = () => {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
    if (progress) progress.style.width = `${pct}%`;
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
  };
  setScrollState();
  window.addEventListener("scroll", setScrollState, { passive: true });
  window.addEventListener("resize", setScrollState, { passive: true });

  /* Mobile navigation. */
  const menuButton = $("[data-menu]");
  const mobileNav = $("[data-mobile-nav]");
  const menuLabel = $("[data-menu-label]");
  const setMenuState = (open) => {
    if (!menuButton || !mobileNav) return;
    menuButton.setAttribute("aria-expanded", String(open));
    mobileNav.hidden = !open;
    if (menuLabel) menuLabel.textContent = open ? "Close menu" : "Open menu";
  };
  const closeMenu = () => setMenuState(false);
  if (menuButton && mobileNav) {
    menuButton.addEventListener("click", () => {
      const open = menuButton.getAttribute("aria-expanded") === "true";
      setMenuState(!open);
      if (!open) {
        const first = mobileNav.querySelector("a");
        if (first) first.focus({ preventScroll: true });
      }
    });
    $$("a", mobileNav).forEach((link) => link.addEventListener("click", () => {
      const id = link.getAttribute("href");
      closeMenu();
      const target = id && id.startsWith("#") ? document.querySelector(id) : null;
      if (target) {
        target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
      } else {
        menuButton.focus({ preventScroll: true });
      }
    }));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (!mobileNav.hidden) {
          closeMenu();
          menuButton.focus();
        }
      }
    });
    document.addEventListener("click", (event) => {
      if (mobileNav.hidden) return;
      if (!mobileNav.contains(event.target) && !menuButton.contains(event.target)) closeMenu();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 1024) closeMenu();
    });
  }

  /* Hero sample model. Simplified steady-state availability, matching the
     illustration in the evidence section. */
  const demo = $(".demo");
  const serverB = $("[data-server-b]");
  const repair = $("[data-repair]");
  const results = {
    availability: $("[data-result-availability]"),
    mtbf: $("[data-result-mtbf]"),
    downtime: $("[data-result-downtime]"),
    lambda: $("[data-result-lambda]"),
  };
  const blocks = [
    { key: "mmi", lambda: 20e-6 },
    { key: "fots", lambda: 40e-6 },
    { key: "server", lambda: 25e-6 },
    { key: "out", lambda: 30e-6 },
  ];
  const formatInt = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

  const availabilityOf = (lambda, hours) => 1 / (1 + lambda * hours);

  function renderDemo() {
    if (!demo || !serverB || !repair) return;
    const online = serverB.getAttribute("aria-checked") === "true";
    const hours = Number(repair.value) || 4;

    const aMmi = availabilityOf(20e-6, hours);
    const aFots = availabilityOf(40e-6, hours);
    const aServer = availabilityOf(25e-6, hours);
    const aOut = availabilityOf(30e-6, hours);
    const aPair = online ? 1 - (1 - aServer) * (1 - aServer) : aServer;
    const systemAvailability = aMmi * aFots * aPair * aOut;

    const lambdaPair = online ? 2 * 25e-6 * 25e-6 * hours : 25e-6;
    const lambdaTotal = 20e-6 + 40e-6 + lambdaPair + 30e-6;
    const mtbf = 1 / lambdaTotal;
    const downtime = (1 - systemAvailability) * 8760;

    demo.classList.toggle("is-b-offline", !online);
    const switchText = $("[data-switch-text]", demo);
    if (switchText) switchText.textContent = online ? "Online" : "Offline";
    $$("[data-state-text]", demo).forEach((node) => {
      node.textContent = online ? "online" : "offline";
    });

    if (results.availability) results.availability.textContent = `${(systemAvailability * 100).toFixed(3)}%`;
    if (results.mtbf) results.mtbf.textContent = `${formatInt.format(Math.round(mtbf))} h`;
    if (results.downtime) results.downtime.textContent = `${downtime.toFixed(2)} h/year`;
    if (results.lambda) results.lambda.innerHTML = `${(lambdaTotal * 1e6).toFixed(1)} × 10<sup>−6</sup>/h`;
  }

  if (serverB) {
    serverB.addEventListener("click", () => {
      const online = serverB.getAttribute("aria-checked") === "true";
      serverB.setAttribute("aria-checked", String(!online));
      renderDemo();
    });
  }
  if (repair) repair.addEventListener("change", renderDemo);
  renderDemo();

  /* Module tabs. */
  function initTabs({ tabSelector, panelSelector, attr, onChange }) {
    const tabs = $$(tabSelector);
    const panels = $$(panelSelector);
    if (!tabs.length) return;
    const activate = (next, focus = false) => {
      const key = next.dataset[attr];
      tabs.forEach((tab) => {
        const active = tab === next;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
        if (active && focus) tab.focus();
      });
      panels.forEach((panel) => {
        const active = panel.dataset.panel === key;
        panel.hidden = !active;
        panel.classList.toggle("is-entering", active);
        if (active) {
          window.setTimeout(() => panel.classList.remove("is-entering"), 320);
        }
      });
      if (onChange) onChange(key);
    };
    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activate(tab));
      tab.addEventListener("keydown", (event) => {
        let target = null;
        if (event.key === "ArrowDown" || event.key === "ArrowRight") target = tabs[(index + 1) % tabs.length];
        if (event.key === "ArrowUp" || event.key === "ArrowLeft") target = tabs[(index - 1 + tabs.length) % tabs.length];
        if (event.key === "Home") target = tabs[0];
        if (event.key === "End") target = tabs[tabs.length - 1];
        if (target) {
          event.preventDefault();
          activate(target, true);
        }
      });
    });
  }

  const modulePanels = $("[data-module-panels]");
  initTabs({
    tabSelector: "[data-module]",
    panelSelector: "[data-module-panels] .module-panel",
    attr: "module",
    onChange: () => {
      if (modulePanels && window.matchMedia("(max-width: 1024px)").matches) {
        modulePanels.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest" });
      }
    },
  });

  /* Current section in the desktop nav. */
  const navLinks = $$(".nav-links a");
  const sections = navLinks
    .map((link) => {
      const id = link.getAttribute("href");
      const section = id && id.startsWith("#") ? document.querySelector(id) : null;
      return section ? { link, section } : null;
    })
    .filter(Boolean);

  if ("IntersectionObserver" in window && sections.length) {
    const visible = new Set();
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      });
      sections.forEach(({ link, section }) => {
        link.classList.toggle("is-current", visible.has(section));
      });
    }, { rootMargin: "-38% 0px -56% 0px", threshold: 0 });
    sections.forEach(({ section }) => observer.observe(section));
  }

  /* Contact form: the API sends a team notification and a customer receipt. */
  const form = $("[data-contact-form]");
  if (form) {
    const status = $("[data-form-status]", form);
    const submit = $("[data-submit]", form);

    const setStatus = (message, state) => {
      if (!status) return;
      status.textContent = message;
      status.classList.remove("is-error", "is-ok");
      if (state) status.classList.add(state);
    };

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      const fields = new FormData(form);
      const data = {
        name: String(fields.get("name") || "").trim(),
        organisation: String(fields.get("organisation") || "").trim(),
        email: String(fields.get("email") || "").trim(),
        query: String(fields.get("query") || "").trim(),
        consent: fields.get("consent") === "yes",
      };

      if (submit) {
        submit.disabled = true;
        submit.textContent = "Sending…";
      }
      setStatus("");

      try {
        const response = await fetch("/api/contact", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data),
        });
        const type = response.headers.get("content-type") || "";
        const result = type.includes("application/json")
          ? await response.json().catch(() => null)
          : null;
        if (response.ok && result && result.ok) {
          form.reset();
          setStatus("Your enquiry was sent. A copy has been emailed to you.", "is-ok");
        } else {
          setStatus(result?.error || "We could not send your enquiry. Please try again later.", "is-error");
        }
      } catch {
        setStatus("We could not send your enquiry. Please try again later.", "is-error");
      } finally {
        if (submit) {
          submit.disabled = false;
          submit.textContent = "Send enquiry";
        }
      }
    });
  }
})();
