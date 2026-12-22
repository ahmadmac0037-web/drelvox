// Root-relative links suit the Netlify root host; if this file is
  // ever served under the old GitHub Pages subpaths, keep links
  // inside that subpath instead of escaping to the domain root.
  (function () {
    var m = window.location.pathname.match(/^\/(drelvox|drelvo)\//);
    if (!m) return;
    var prefix = "/" + m[1] + "/";
    var links = document.querySelectorAll("a[data-path]");
    for (var i = 0; i < links.length; i++) {
      links[i].setAttribute("href", prefix + links[i].getAttribute("data-path"));
    }
  })();
