(function () {
  try {
    var preset = localStorage.getItem("bozkiredu-theme-preset");
    var legacy = localStorage.getItem("color-scheme");
    var osDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    var darkPresets = {
      "bw-dark": "#000000",
      midnight: "#0b0f17",
      terminal: "#070c09",
      amber: "#14100c"
    };
    var lightPresets = {
      "bw-light": "#ffffff",
      paper: "#f7f4ec"
    };
    var chosen =
      preset ||
      (legacy === "dark"
        ? "bw-dark"
        : legacy === "light"
          ? "bw-light"
          : osDark
            ? "bw-dark"
            : "bw-light");
    var valid = darkPresets[chosen] || lightPresets[chosen] ? chosen : osDark ? "bw-dark" : "bw-light";
    var isDark = Boolean(darkPresets[valid]);
    var mode = isDark ? "dark" : "light";
    var bg = darkPresets[valid] || lightPresets[valid] || "#ffffff";
    var root = document.documentElement;
    root.dataset.theme = mode;
    root.dataset.preset = valid;
    var cs = document.querySelector('meta[name="color-scheme"]');
    if (cs) cs.setAttribute("content", mode);
    var tc = document.getElementById("theme-color-meta");
    if (tc) tc.setAttribute("content", bg);

    var lowRam = localStorage.getItem("bozkiredu-donustur-lowram") === "1";
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (lowRam) {
      root.dataset.animations = "off";
      root.dataset.effects = "off";
    }
    if (lowRam || reduced) {
      root.dataset.bootInstant = "1";
    }
  } catch (_e) {}
})();
