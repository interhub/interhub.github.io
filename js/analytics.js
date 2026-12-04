/* Visitor actions for Yandex Metrika goals (counter 112497058) and nana800
   analytics events (js/nana800-analytics.js).

   Metrika goal                nana800 event
   - contact_click             contact_clicked {contact_channel} plus
                               telegram_clicked / email_clicked / phone_clicked /
                               linkedin_clicked / instagram_clicked: any way to
                               reach Stepan
   - contact_linkedin          (covered by linkedin_clicked)
   - cta_contact               contact_cta_clicked: links and buttons to #contact
   - cta_projects              projects_cta_clicked: links and buttons to #work
   - contact_section_view      section_viewed {section: contact}: once per page view
   - lang_switch {to}          language_changed {new_language, previous_language}

   Every click event carries `place`: the section of the page where it happened.
   One capture-phase listener on document, so links re-rendered by a language
   switch keep being tracked and the language button is still in the DOM. */
(function () {
  "use strict";

  var COUNTER_ID = 112497058;

  function goal(name, params) {
    if (typeof window.ym !== "function") return;
    window.ym(COUNTER_ID, "reachGoal", name, params || {});
  }

  function track(name, props) {
    var analytics = window.SITE_ANALYTICS;
    if (analytics) analytics.track(name, props);
  }

  function flush() {
    var analytics = window.SITE_ANALYTICS;
    if (analytics) analytics.flush();
  }

  function channelOf(href) {
    if (/^mailto:/i.test(href)) return "email";
    if (/^tel:/i.test(href)) return "phone";
    if (/(^|\/\/)(www\.)?t\.me\//i.test(href)) return "telegram";
    if (/linkedin\.com\//i.test(href)) return "linkedin";
    if (/instagram\.com\//i.test(href)) return "instagram";
    return null;
  }

  function placeOf(node) {
    if (node.closest("#mobile-menu")) return "mobile_menu";
    if (node.closest("#nav-root")) return "nav";
    if (node.closest(".contact__cta")) return "contact_button";
    var section = node.closest("section[id], footer");
    if (!section) return "page";
    return section.id ? section.id.replace(/-root$/, "") : "footer";
  }

  /* The page stays open after a mail or phone link and after a link to a new tab */
  function keepsPageOpen(link, channel) {
    return channel === "email" || channel === "phone" || link.getAttribute("target") === "_blank";
  }

  function onClick(event) {
    var target = event.target;
    if (!target || !target.closest) return;

    var langBtn = target.closest(".lang__btn");
    if (langBtn) {
      if (!langBtn.classList.contains("is-active")) {
        var to = langBtn.getAttribute("data-lang") || langBtn.textContent.trim().toLowerCase();
        goal("lang_switch", { to: to });
        track("language_changed", {
          new_language: to,
          previous_language: document.documentElement.lang,
          place: placeOf(langBtn)
        });
      }
      return;
    }

    var link = target.closest("a[href]");
    if (!link) return;
    var href = link.getAttribute("href") || "";
    var place = placeOf(link);

    var channel = channelOf(href);
    if (channel) {
      goal("contact_click", { channel: channel, place: place });
      if (channel === "linkedin") goal("contact_linkedin", { place: place });
      track(channel + "_clicked", { place: place });
      track("contact_clicked", { contact_channel: channel, place: place });
      if (keepsPageOpen(link, channel)) flush();
      return;
    }
    if (href === "#contact") {
      goal("cta_contact", { place: place });
      track("contact_cta_clicked", { place: place });
    } else if (href === "#work") {
      goal("cta_projects", { place: place });
      track("projects_cta_clicked", { place: place });
    }
  }

  /* The contact block counts as reached when 35% of it is on screen, or when it
     fills 35% of the screen: on a phone the block is taller than the screen */
  function contactReached(entry) {
    if (!entry.isIntersecting) return false;
    return entry.intersectionRatio >= 0.35 || entry.intersectionRect.height >= 0.35 * window.innerHeight;
  }

  function watchContactSection() {
    var section = document.getElementById("contact");
    if (!section || !("IntersectionObserver" in window)) return;
    var observer = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (contactReached(entries[i])) {
          goal("contact_section_view");
          track("section_viewed", { section: "contact" });
          observer.disconnect();
          return;
        }
      }
    }, { threshold: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35] });
    observer.observe(section);
  }

  document.addEventListener("click", onClick, true);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", watchContactSection);
  } else {
    watchContactSection();
  }
})();
