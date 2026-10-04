/* Glow by Eve — shared behaviour for every page. Vanilla JS, no libraries. */
(function () {
  "use strict";
  var doc = document.documentElement;
  doc.classList.add("js");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- preload splash ---------- */
  var splash = document.querySelector(".splash");
  function hideSplash() { if (splash) splash.classList.add("done"); }
  if (splash) {
    window.addEventListener("load", function () { setTimeout(hideSplash, reduce ? 0 : 350); });
    setTimeout(hideSplash, 3500); // never trap anyone behind it on a slow connection
  }

  /* ---------- smart sticky header ---------- */
  var header = document.querySelector(".site-header");
  var lastY = window.scrollY, ticking = false;
  function onScroll() {
    var y = window.scrollY;
    if (header) {
      header.classList.toggle("scrolled", y > 8);
      if (!document.body.classList.contains("menu-open")) {
        if (y > lastY && y > 140) header.classList.add("hide");
        else if (y < lastY) header.classList.remove("hide");
      }
    }
    lastY = y; ticking = false;
  }
  window.addEventListener("scroll", function () {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });

  /* ---------- mobile menu ---------- */
  var menuBtn = document.querySelector(".menu-btn");
  var links = document.querySelector(".nav-links");
  if (menuBtn && links) {
    menuBtn.addEventListener("click", function () {
      var open = links.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      document.body.classList.toggle("menu-open", open);
    });
    links.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        links.classList.remove("open");
        menuBtn.setAttribute("aria-expanded", "false");
        document.body.classList.remove("menu-open");
      }
    });
  }

  /* ---------- scroll reveal ---------- */
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("in"); });
  }

  /* ---------- hero fan: gentle pointer tilt on desktop ---------- */
  var fan = document.querySelector(".fan");
  var stack = document.querySelector(".fan-stack");
  if (fan && stack && !reduce && window.matchMedia("(hover: hover)").matches) {
    var raf = null;
    fan.addEventListener("pointermove", function (e) {
      var r = fan.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () {
        stack.style.transform = "rotateY(" + (px * 8).toFixed(2) + "deg) rotateX(" + (-py * 6).toFixed(2) + "deg)";
      });
    });
    fan.addEventListener("pointerleave", function () { stack.style.transform = ""; });
  }

  /* ---------- today's hours ---------- */
  var today = new Date().getDay(); // 0 = Sunday
  var row = document.querySelector('.hours tr[data-day="' + today + '"]');
  if (row) row.classList.add("today");

  /* ---------- films: poster first, tap to play, nothing autoplays ---------- */
  var ICON_SOUND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>';
  var ICON_SOUND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6M16 9l6 6"/></svg>';

  var films = Array.prototype.slice.call(document.querySelectorAll(".film"));

  function pauseOthers(except) {
    films.forEach(function (f) {
      if (f !== except) {
        var v = f.querySelector("video");
        if (v && !v.paused) v.pause();
      }
    });
  }

  function setSoundIcon(film) {
    var v = film.querySelector("video"), b = film.querySelector(".snd");
    if (!b) return;
    b.innerHTML = v.muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
    b.setAttribute("aria-label", v.muted ? "Turn sound on" : "Turn sound off");
  }

  films.forEach(function (film, idx) {
    var v = film.querySelector("video");
    var poster = film.querySelector(".film-poster");
    var bar = film.querySelector(".film-bar i");
    var snd = film.querySelector(".snd");
    var full = film.querySelector(".full");
    if (!v || !poster) return;

    poster.addEventListener("click", function () {
      pauseOthers(film);
      v.muted = false; // one playing video at a time, so one sound at a time
      setSoundIcon(film);
      var p = v.play();
      if (p && p.catch) p.catch(function () { v.muted = true; setSoundIcon(film); v.play(); });
    });
    v.addEventListener("click", function () { v.pause(); });
    v.addEventListener("play", function () {
      pauseOthers(film);
      film.classList.add("playing"); film.classList.remove("paused");
    });
    v.addEventListener("pause", function () {
      film.classList.remove("playing");
      film.classList.toggle("paused", v.currentTime > 0 && !v.ended);
    });
    v.addEventListener("ended", function () {
      film.classList.remove("playing", "paused");
      v.currentTime = 0;
      if (bar) bar.style.width = "0";
    });
    v.addEventListener("timeupdate", function () {
      if (bar && v.duration) bar.style.width = (100 * v.currentTime / v.duration).toFixed(2) + "%";
    });
    if (snd) snd.addEventListener("click", function (e) {
      e.stopPropagation();
      v.muted = !v.muted;
      setSoundIcon(film);
    });
    if (full) full.addEventListener("click", function (e) {
      e.stopPropagation();
      openPlayer(idx);
    });
  });

  /* ---------- full-size player with prev / next ---------- */
  var player = document.querySelector(".player");
  if (player && films.length) {
    var pv = player.querySelector("video");
    var pTitle = player.querySelector(".player-cap b");
    var pNote = player.querySelector(".player-cap span");
    var pCount = player.querySelector(".player-count");
    var current = 0, lastFocus = null;

    function load(i, startAt) {
      current = (i + films.length) % films.length;
      var f = films[current], src = f.querySelector("video");
      pv.src = src.currentSrc || src.getAttribute("src");
      pv.poster = src.getAttribute("poster") || "";
      pTitle.textContent = f.dataset.title || "";
      pNote.textContent = f.dataset.note || "";
      pCount.textContent = (current + 1) + " / " + films.length;
      pv.currentTime = startAt || 0;
      pv.muted = false;
      var p = pv.play();
      if (p && p.catch) p.catch(function () {});
    }
    window.openPlayer = openPlayer;
    function openPlayer(i) {
      var src = films[i].querySelector("video");
      var t = src.currentTime || 0;
      pauseOthers(null);
      lastFocus = document.activeElement;
      player.classList.add("open");
      document.body.style.overflow = "hidden";
      load(i, t);
      player.querySelector(".player-close").focus();
    }
    function closePlayer() {
      pv.pause(); pv.removeAttribute("src"); pv.load();
      player.classList.remove("open");
      document.body.style.overflow = "";
      if (lastFocus) lastFocus.focus();
    }
    player.querySelector(".player-close").addEventListener("click", closePlayer);
    player.querySelector(".player-prev").addEventListener("click", function () { load(current - 1); });
    player.querySelector(".player-next").addEventListener("click", function () { load(current + 1); });
    pv.addEventListener("click", function () { if (pv.paused) pv.play(); else pv.pause(); });
    document.addEventListener("keydown", function (e) {
      if (!player.classList.contains("open")) return;
      if (e.key === "Escape") closePlayer();
      else if (e.key === "ArrowLeft") load(current - 1);
      else if (e.key === "ArrowRight") load(current + 1);
    });
  }
})();
