/* Projects and companies grid (cases / work section). */
(function () {
  "use strict";

  var UI = window.SITE_UI;
  var el = UI.el, clear = UI.clear, $ = UI.$;
  var casesPhotoWrap = UI.casesPhotoWrap, projectTitle = UI.projectTitle;
  var projectStars = UI.projectStars, projectStarCount = UI.projectStarCount, projectStarClass = UI.projectStarClass;
  var ROOT = window.SITE_STATIC.root;

  /* Survives re-rendering on a language switch. */
  var expanded = false;

  function toggleButton(grid, c) {
    var button = el("button", { type: "button", class: "btn btn--ghost cases__toggle", "aria-controls": "cases-grid" });
    function paint() {
      button.textContent = expanded ? c.showLess : c.showAll + " (" + c.items.length + ")";
      button.setAttribute("aria-expanded", String(expanded));
      grid.classList.toggle("is-collapsed", !expanded);
    }
    button.addEventListener("click", function () {
      expanded = !expanded;
      paint();
      /* After collapsing, the button is far above the old position. */
      if (!expanded) button.scrollIntoView({ block: "center" });
    });
    paint();
    return button;
  }

  function renderCases(t) {
    var host = $("cases-root");
    clear(host);
    var c = t.cases;

    var inner = el("div", { class: "section__inner cases__inner" }, [
      el("span", { class: "section-index", "data-fill": "", "aria-hidden": "true" }, ["05"]),
      el("div", { class: "cases__intro" }, [
        el("div", { class: "cases__intro-copy" }, [
          el("p", { class: "eyebrow" }, [c.sectionTitle]),
          el("h2", { class: "headline", "data-splitting": "" }, [c.headline]),
          el("p", { class: "lead-body cases__lead" }, [c.lead]),
        ]),
        casesPhotoWrap(
          c.photoNote,
          "cases__figure",
          "cases__video",
          [
            { src: ROOT + "assets/video/work-vibe.webm", type: "video/webm" },
            { src: ROOT + "assets/video/work-vibe.mp4", type: "video/mp4" },
          ],
          ROOT + "assets/video/work-vibe-poster.webp"
        ),
      ]),
      el("div", { class: "cases__legends" }, [
        el("div", { class: "cases__legend" }, [
          projectStars(3),
          el("span", { class: "mono" }, [c.legend]),
        ]),
        el("div", { class: "cases__legend" }, [
          projectStars(2),
          el("span", { class: "mono" }, [c.legendMedium]),
        ]),
      ]),
    ]);

    var grid = el("div", { class: "cases__grid" + (expanded ? "" : " is-collapsed"), id: "cases-grid" });
    c.items.forEach(function (p, i) {
      var num = i + 1 < 10 ? "0" + (i + 1) : String(i + 1);
      var head = el("div", { class: "work-cell__top" }, [
        el("span", { class: "mono work-cell__num" }, [num]),
        projectTitle("h3", "work-cell__title", p.title, c.visit),
      ]);
      var stars = projectStarCount(p);
      var cell = el("article", { class: "work-cell reveal" + projectStarClass(stars) }, [
        head,
        el("p", { class: "mono work-cell__role" }, [p.role]),
        el("p", { class: "lead-body work-cell__oneline" }, [p.oneline]),
      ]);
      if (stars) cell.appendChild(projectStars(stars));
      grid.appendChild(cell);
    });
    inner.appendChild(grid);
    inner.appendChild(toggleButton(grid, c));

    inner.appendChild(el("div", { class: "credential reveal" }, [
      el("p", { class: "credential__text" }, [c.credential.text]),
    ]));
    host.appendChild(inner);
  }

  window.SITE_SECTIONS = window.SITE_SECTIONS || {};
  window.SITE_SECTIONS.cases = renderCases;
})();
