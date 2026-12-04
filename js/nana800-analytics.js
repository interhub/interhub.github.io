/* Own analytics nana800 (cloud.nana800.io, organization BEKENDER.RU).

   The ingest key is public: it only accepts events of this one project and
   opens nothing else in the API. A personal API key never goes into the site.
   Local previews collect nothing; crawlers and browsers driven by a program
   are skipped by the library itself.

   Visitors are anonymous: the user id is a random device id kept in
   localStorage. Every event carries the page, the visit (what brought this
   session: channel, source, utm tags, referrer, entry page), the first visit
   of the browser and the device.

   The library loads from the CDN after the page starts; events tracked before
   it arrives wait in `pending`. Any error stays here: the site works the same
   without analytics.

   API for the page: window.SITE_ANALYTICS.track(name, props) and .flush(). */
(function () {
  "use strict";

  var INGEST_KEY = "ingest_78d1a6f53915d17c934729645a0d6329";
  var PROJECT_ID = "6b1296b1a17b455d6d67ca60";
  var SDK_URL = "https://cdn.jsdelivr.net/npm/nana800-analytics@1.3.0/dist/nana800-analytics.min.js";

  var DEVICE_ID_KEY = "pi_device_id";
  var USER_PROPS_SESSION_KEY = "pi_user_props_session";
  var SESSION_KEY = "pi_traffic_session";
  var ATTRIBUTION_KEY = "pi_traffic_attribution";

  var LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
  var OWN_DOMAINS = ["personal-info.ru"];
  var TAG_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "yclid", "gclid"];
  var TOUCH_KEYS = ["channel", "source"].concat(TAG_KEYS, ["referrer", "landing_page"]);
  var MAX_VALUE_LENGTH = 200;

  var PAID_MEDIUMS = ["cpc", "ppc", "paid", "cpm", "cpa", "cpv"];
  var EMAIL_MEDIUMS = ["email", "e-mail", "newsletter"];
  var EMAIL_DOMAINS = ["e.mail.ru", "mail.yandex.ru", "mail.google.com"];
  var MAPS_DOMAINS = ["2gis.ru", "2gis.com", "maps.yandex.ru", "maps.google.com", "maps.app.goo.gl"];
  var MAPS_SOURCES = ["2gis", "yandex_maps", "yandexmaps", "google_maps", "googlemaps"];
  var SEARCH_DOMAINS = ["ya.ru", "bing.com", "duckduckgo.com", "go.mail.ru", "rambler.ru", "baidu.com"];
  /* google.* and yandex.* in any country zone: google.com, google.ru, yandex.com.tr */
  var SEARCH_HOST_PATTERN = /(^|\.)(google|yandex)\.(com?\.)?[a-z]{2,3}$/;
  var SOCIAL_DOMAINS = ["t.me", "telegram.org", "vk.com", "vk.ru", "ok.ru", "dzen.ru", "youtube.com", "youtu.be",
    "instagram.com", "facebook.com", "x.com", "t.co", "tiktok.com", "rutube.ru", "linkedin.com", "habr.com"];
  /* Order matters: the first match wins */
  var AI_ASSISTANTS = [
    { id: "chatgpt", hosts: ["chatgpt.com", "chat.openai.com"], sources: ["openai"] },
    { id: "perplexity", hosts: ["perplexity.ai"] },
    { id: "claude", hosts: ["claude.ai"] },
    { id: "gemini", hosts: ["gemini.google.com"] },
    { id: "copilot", hosts: ["copilot.microsoft.com"] },
    { id: "deepseek", hosts: ["chat.deepseek.com", "deepseek.com"] },
    { id: "alice", hosts: ["alice.yandex.ru"], sources: ["yandex_neuro", "neuro", "alisa"] },
    { id: "gigachat", hosts: ["giga.chat", "gigachat.ru"] },
    { id: "grok", hosts: ["grok.com"] }
  ];

  var context = null;
  var sdk = null;
  var pending = [];

  function clean(value) {
    return String(value == null ? "" : value).trim().slice(0, MAX_VALUE_LENGTH);
  }

  function token(value) {
    return String(value || "").toLowerCase().replace(/^www\./, "");
  }

  function hostMatches(host, domains) {
    if (!host) return false;
    for (var i = 0; i < domains.length; i++) {
      if (host === domains[i] || host.slice(-(domains[i].length + 1)) === "." + domains[i]) return true;
    }
    return false;
  }

  function storage(kind) {
    try {
      return window[kind];
    } catch (e) {
      return null;
    }
  }

  function readItem(kind, key) {
    try {
      var s = storage(kind);
      return s ? s.getItem(key) : null;
    } catch (e) {
      return null;
    }
  }

  function writeItem(kind, key, value) {
    try {
      var s = storage(kind);
      if (s) s.setItem(key, value);
    } catch (e) {
      /* Blocked or full storage: the value lives for this page only */
    }
  }

  function readJson(kind, key) {
    try {
      var raw = readItem(kind, key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function randomId() {
    try {
      return window.crypto.randomUUID();
    } catch (e) {
      return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
    }
  }

  function isTouch(value) {
    return !!value && typeof value === "object" && typeof value.channel === "string";
  }

  function classify(touch, referrerHost, referrerPath) {
    var utmSource = token(touch.utm_source);
    var utmMedium = token(touch.utm_medium);
    var source = utmSource || referrerHost;

    if (touch.yclid) return { channel: "ads", source: source || "yandex" };
    if (touch.gclid) return { channel: "ads", source: source || "google" };
    if (PAID_MEDIUMS.indexOf(utmMedium) !== -1) return { channel: "ads", source: source || "unknown" };

    for (var i = 0; i < AI_ASSISTANTS.length; i++) {
      var a = AI_ASSISTANTS[i];
      if (hostMatches(referrerHost, a.hosts) || utmSource === a.id ||
          (a.sources && a.sources.indexOf(utmSource) !== -1) || hostMatches(utmSource, a.hosts)) {
        return { channel: "ai", source: a.id };
      }
    }

    if (EMAIL_MEDIUMS.indexOf(utmMedium) !== -1 || hostMatches(referrerHost, EMAIL_DOMAINS)) {
      return { channel: "email", source: source || "email" };
    }
    var isMapsReferrer = hostMatches(referrerHost, MAPS_DOMAINS) ||
      (SEARCH_HOST_PATTERN.test(referrerHost) && referrerPath.indexOf("/maps") === 0);
    if (isMapsReferrer || MAPS_SOURCES.indexOf(utmSource) !== -1) return { channel: "maps", source: source };
    if (hostMatches(referrerHost, SEARCH_DOMAINS) || SEARCH_HOST_PATTERN.test(referrerHost)) {
      return { channel: "search", source: source };
    }
    if (hostMatches(referrerHost, SOCIAL_DOMAINS)) return { channel: "social", source: source };
    if (hostMatches(referrerHost, OWN_DOMAINS) || referrerHost === token(location.hostname)) {
      return { channel: "internal", source: referrerHost };
    }
    if (source) return { channel: "referral", source: source };
    return { channel: "direct", source: "direct" };
  }

  /* The entry described by the current address and referrer */
  function currentTouch() {
    var params = new URLSearchParams(location.search);
    var touch = {};
    var hasTags = false;
    TAG_KEYS.forEach(function (key) {
      touch[key] = clean(params.get(key));
      if (touch[key]) hasTags = true;
    });

    /* Only a web page counts as a referrer, app schemes like android-app:// are ignored */
    var ref = null;
    try {
      ref = document.referrer ? new URL(document.referrer) : null;
    } catch (e) {
      ref = null;
    }
    var isWebReferrer = !!ref && /^https?:$/.test(ref.protocol);
    var referrerHost = isWebReferrer ? token(ref.hostname) : "";
    var referrerPath = isWebReferrer ? ref.pathname : "";
    var isOwnReferrer = hostMatches(referrerHost, OWN_DOMAINS) || referrerHost === token(location.hostname);

    touch.referrer = isWebReferrer ? clean(ref.origin + ref.pathname) : "";
    touch.landing_page = clean(location.pathname);
    touch.time = Date.now();
    var kind = classify(touch, referrerHost, referrerPath);
    touch.channel = kind.channel;
    touch.source = kind.source;
    return { touch: touch, fromOutside: hasTags || (referrerHost !== "" && !isOwnReferrer) };
  }

  /* Same entry again: a reload of the entry page keeps its tags and referrer */
  function sameEntry(a, b) {
    for (var i = 0; i < TAG_KEYS.length; i++) {
      if (a[TAG_KEYS[i]] !== b[TAG_KEYS[i]]) return false;
    }
    return a.referrer === b.referrer && a.landing_page === b.landing_page;
  }

  /* Session touch: the entry of this tab session. Initial touch: the first entry
     of this browser. Last touch: the latest entry from outside the site. An entry
     without tags and referrer keeps the last touch. */
  function resolveTraffic() {
    var current = currentTouch();
    var touch = current.touch;

    var storedSession = readJson("sessionStorage", SESSION_KEY);
    var keepSession = !!storedSession && typeof storedSession.id === "string" && isTouch(storedSession.touch) &&
      !(current.fromOutside && !sameEntry(storedSession.touch, touch));
    var session = keepSession ? storedSession : { id: randomId(), touch: touch };
    if (!keepSession) writeItem("sessionStorage", SESSION_KEY, JSON.stringify(session));

    var stored = readJson("localStorage", ATTRIBUTION_KEY) || {};
    var storedInitial = isTouch(stored.initial) ? stored.initial : null;
    var storedLast = isTouch(stored.last) ? stored.last : null;
    var storedFirstSessionId = typeof stored.firstSessionId === "string" ? stored.firstSessionId : null;
    var initial = storedInitial || touch;
    var last = storedLast && (!current.fromOutside || sameEntry(storedLast, touch)) ? storedLast : touch;
    var firstSessionId = storedFirstSessionId !== null ? storedFirstSessionId : (storedInitial ? "" : session.id);
    if (initial !== storedInitial || last !== storedLast || firstSessionId !== storedFirstSessionId) {
      writeItem("localStorage", ATTRIBUTION_KEY, JSON.stringify({ initial: initial, last: last, firstSessionId: firstSessionId }));
    }

    return {
      sessionId: session.id,
      isNewSession: !keepSession,
      isFirstSession: firstSessionId === session.id,
      session: session.touch,
      initial: initial,
      last: last
    };
  }

  function getDeviceId() {
    var stored = readItem("localStorage", DEVICE_ID_KEY);
    if (stored) return stored;
    var id = randomId();
    writeItem("localStorage", DEVICE_ID_KEY, id);
    return id;
  }

  function getOs(ua, isIpadOs) {
    if (/iPhone|iPad|iPod/.test(ua) || isIpadOs) return "ios";
    if (/Android/.test(ua)) return "android";
    if (/Windows/.test(ua)) return "windows";
    if (/CrOS/.test(ua)) return "chromeos";
    if (/Macintosh|Mac OS X/.test(ua)) return "macos";
    if (/Linux/.test(ua)) return "linux";
    return "other";
  }

  function getBrowser(ua) {
    if (/YaBrowser|YaSearchBrowser/.test(ua)) return "yandex";
    if (/Edg(e|A|iOS)?\//.test(ua)) return "edge";
    if (/OPR\/|Opera/.test(ua)) return "opera";
    if (/SamsungBrowser/.test(ua)) return "samsung";
    if (/Firefox|FxiOS/.test(ua)) return "firefox";
    if (/CriOS|Chrome/.test(ua)) return "chrome";
    if (/Safari/.test(ua)) return "safari";
    return "other";
  }

  /* Country of the browser language settings: "ru-RU" gives RU, "zh-Hans-CN" gives CN.
     The analytics server does not resolve a country from the address, so this is
     the country breakdown of the dashboard */
  function getBrowserCountry() {
    var tags = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || ""];
    for (var i = 0; i < tags.length; i++) {
      var parts = String(tags[i]).split("-");
      for (var j = 1; j < parts.length; j++) {
        if (/^[A-Za-z]{2}$/.test(parts[j])) return parts[j].toUpperCase();
      }
    }
    return "";
  }

  function getDevice() {
    var ua = navigator.userAgent;
    /* iPadOS Safari presents itself as a Mac with a touch screen */
    var isIpadOs = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
    var os = getOs(ua, isIpadOs);
    var isTablet = /iPad/.test(ua) || isIpadOs || (os === "android" && !/Mobile/.test(ua));
    var isPhone = !isTablet && (os === "ios" || os === "android" || /Mobi/.test(ua));
    return {
      device_type: isTablet ? "tablet" : isPhone ? "mobile" : "desktop",
      os: os,
      browser: getBrowser(ua),
      language: navigator.language || "",
      browser_country: getBrowserCountry(),
      screen_width: String(window.screen.width),
      screen_height: String(window.screen.height)
    };
  }

  /* Values are strings in nana800 analytics; empty values are not sent */
  function toProperties(data) {
    var out = {};
    Object.keys(data).forEach(function (key) {
      var value = data[key];
      if (value !== undefined && value !== null && value !== "") out[key] = String(value);
    });
    return out;
  }

  function assign(target, source) {
    Object.keys(source).forEach(function (key) {
      target[key] = source[key];
    });
    return target;
  }

  function touchProperties(prefix, touch) {
    var out = {};
    TOUCH_KEYS.forEach(function (key) {
      var name = key === "channel" || key === "source" ? "traffic_" + key : key;
      out[prefix + name] = touch[key];
    });
    return out;
  }

  /* Data of every event: the page, the visit, the first visit of the browser
     (charts break down by event properties only) and the device */
  function commonProperties(ctx) {
    var t = ctx.traffic;
    return assign({
      page_path: location.pathname,
      location_origin: location.origin,
      site_language: document.documentElement.lang,
      session_id: t.sessionId,
      is_new_session: t.isNewSession,
      visitor_type: t.isFirstSession ? "new" : "returning",
      traffic_channel: t.session.channel,
      traffic_source: t.session.source,
      utm_source: t.session.utm_source,
      utm_medium: t.session.utm_medium,
      utm_campaign: t.session.utm_campaign,
      utm_content: t.session.utm_content,
      utm_term: t.session.utm_term,
      yclid: t.session.yclid,
      gclid: t.session.gclid,
      referrer: t.session.referrer,
      entry_page: t.session.landing_page,
      initial_traffic_channel: t.initial.channel,
      initial_traffic_source: t.initial.source,
      initial_utm_source: t.initial.utm_source,
      initial_utm_medium: t.initial.utm_medium,
      initial_utm_campaign: t.initial.utm_campaign,
      initial_landing_page: t.initial.landing_page
    }, assign(assign({}, ctx.device), {
      window_width: window.innerWidth,
      window_height: window.innerHeight
    }));
  }

  function createSdk(api) {
    var config = {
      apiKey: INGEST_KEY,
      appProjectId: PROJECT_ID,
      optOut: LOCAL_HOSTS.indexOf(location.hostname) !== -1 || location.protocol === "file:"
    };
    try {
      return api.createNana800Analytics(config);
    } catch (e) {
      /* Blocked site data: the queue lives in memory only */
      return api.createNana800Analytics(assign(config, { disableStorage: true }));
    }
  }

  /* Identify the device; user properties once per session: the first and the
     latest entry from outside */
  function startSdk(instance, ctx) {
    instance.identify(ctx.deviceId);
    if (readItem("sessionStorage", USER_PROPS_SESSION_KEY) === ctx.traffic.sessionId) return;
    var props = assign(assign(touchProperties("initial_", ctx.traffic.initial), {
      initial_visit_time: new Date(ctx.traffic.initial.time).toISOString()
    }), assign(touchProperties("last_", ctx.traffic.last), ctx.device));
    instance.setUserProperties(ctx.deviceId, toProperties(props));
    writeItem("sessionStorage", USER_PROPS_SESSION_KEY, ctx.traffic.sessionId);
  }

  function track(name, properties) {
    if (!context) return;
    try {
      var data = toProperties(assign(commonProperties(context), properties || {}));
      if (sdk) sdk.track(name, data);
      else pending.push({ name: name, properties: data });
    } catch (e) {
      console.warn("Analytics: track failed", e);
    }
  }

  /* Send the queue now. Only after clicks that keep the page open (mail, phone,
     new tab): the library takes events out of the stored queue before the
     request, so a request cut by leaving the page would lose them. Without this
     the queue goes every 20 s and on the next visit. */
  function flush() {
    if (!sdk) return;
    try {
      sdk.flush().catch(function () { return undefined; });
    } catch (e) {
      console.warn("Analytics: flush failed", e);
    }
  }

  function loadSdk() {
    var script = document.createElement("script");
    script.src = SDK_URL;
    script.async = true;
    script.crossOrigin = "anonymous";
    script.onload = function () {
      try {
        var instance = createSdk(window.Nana800Analytics);
        startSdk(instance, context);
        pending.splice(0).forEach(function (item) {
          instance.track(item.name, item.properties);
        });
        sdk = instance;
      } catch (e) {
        console.warn("Analytics: start failed", e);
      }
    };
    script.onerror = function () {
      console.warn("Analytics: library failed to load");
    };
    document.head.appendChild(script);
  }

  function start() {
    try {
      context = { deviceId: getDeviceId(), traffic: resolveTraffic(), device: getDevice() };
    } catch (e) {
      console.warn("Analytics: start failed", e);
      return;
    }
    track("page_viewed", { page_title: document.title });
    loadSdk();
  }

  window.SITE_ANALYTICS = { track: track, flush: flush };
  start();
})();
