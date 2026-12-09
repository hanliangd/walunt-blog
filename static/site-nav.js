/* =========================================================
   站点导航行为（site-nav）—— 全站共用，由 base.html 在每个页面引入。

   2026-12-09 从 render.js 抽出：导航的「当前页高亮」和「滚动隐藏」
   都属于站点级行为，原先写在首页专用的 render.js 里，
   导致 /post 页没有高亮、滚动也不隐藏。

   ⚠️ 登录页的 {% block nav %} 是空的（没有 .nav，也没有 header .head），
   所以下面每一段都必须先判断元素是否存在，不能假设导航一定在。
   ========================================================= */

// 详情页归文章站点管
const SECTION_ALIAS = { "/post_detail": "/post", "/create_post": "/post" };
const here = SECTION_ALIAS[location.pathname] ?? location.pathname;

/* ① 当前页高亮：按 location.pathname 给对应链接加 .is-active */
document.querySelectorAll(".nav a").forEach((a) => {
  if (a.getAttribute("href").startsWith("javascript")) return;
  if (new URL(a.href, location.origin).pathname === here) {
    a.classList.add("is-active");
    a.setAttribute("aria-current", "page");
  }
});

/* ② 滚动隐藏导航：往下滚收起来，往上滚放出来。
   用 requestAnimationFrame 节流，不再依赖 lodash。
   （原实现是 _.throttle(…, 200)，而 lodash 从 CDN 引入，断网/被拦就退化成不过滤；
     现在只用了这一个功能，直接去掉这个第三方依赖更省。）
   窄屏下顶栏是 static 的，CSS 已经把 .hidden 的位移关掉，所以这里加类无害。 */
const navbar = document.querySelector("header .head");
if (navbar) {
  let lastScrollY = window.scrollY;
  let ticking = false;

  function handleScroll() {
    const currentScrollY = window.scrollY;
    if (currentScrollY > lastScrollY) {
      navbar.classList.add("hidden");
    } else {
      navbar.classList.remove("hidden");
    }
    lastScrollY = currentScrollY;
  }

  window.addEventListener(
    "scroll",
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        handleScroll();
        ticking = false;
      });
    },
    { passive: true },
  );
}
