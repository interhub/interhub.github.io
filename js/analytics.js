/* Yandex Metrika goals of the site (counter 112497058).
   - contact_click: any way to reach Stepan (Telegram, email, phone, LinkedIn),
     params channel + place (section of the page where the link was clicked).
   - contact_linkedin: LinkedIn click (Metrika's built-in goals cover only
     messenger, email and phone).
   - cta_projects / cta_contact: buttons and links that lead to the work and
     contact sections.
   - contact_section_view: the contact section is on screen, once per page view.
   - lang_switch: the visitor changes the language, param to = new language.
   One capture-phase listener on document, so links re-rendered by a language
   switch keep being tracked and the language button is still in the DOM. */
(function () {
  "use strict";

  var COUNTER_ID = 112497058;

  function goal(name, params) {
    if (typeof window.ym !== "function") return;
    window.ym(COUNTER_ID, "reachGoal", name, params || {});
  }

  function channelOf(href) {
    if (/^mailto:/i.test(href)) return "email";
    if (/^tel:/i.test(href)) return "phone";
    if (/(^|\/\/)(www\.)?t\.me\//i.test(href)) return "telegram";
    if (/linkedin\.com\//i.test(href)) return "linkedin";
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

  function onClick(event) {
    var target = event.target;
    if (!target || !target.closest) return;

    var langBtn = target.closest(".lang__btn");
    if (langBtn) {
      if (!langBtn.classList.contains("is-active")) {
        goal("lang_switch", { to: langBtn.getAttribute("data-lang") || langBtn.textContent.trim().toLowerCase() });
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
      return;
    }
    if (href === "#contact") goal("cta_contact", { place: place });
    else if (href === "#work") goal("cta_projects", { place: place });
  }

  function watchContactSection() {
    var section = document.getElementById("contact");
    if (!section || !("IntersectionObserver" in window)) return;
    var observer = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          goal("contact_section_view");
          observer.disconnect();
          return;
        }
      }
    }, { threshold: 0.35 });
    observer.observe(section);
  }

  document.addEventListener("click", onClick, true);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", watchContactSection);
  } else {
    watchContactSection();
  }
})();
