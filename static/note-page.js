/* =========================================================
   内容页运行时（note-page）—— 文章详情 / 学习笔记 共用
   ---------------------------------------------------------
   用法：
     import { mountNotePage } from './note-page.js'
     mountNotePage({
       crumbPrefix: '我的文章',            // 面包屑前缀，可不传
       load: async () => ({               // 由各页面提供"怎么取数据"
         title,                           // string：<h1>、<title>、面包屑都用它
         meta,                            // string：作者/日期那行；传 '' 就不显示
         markdown,                        // string：原始 md 文本
       }),
     })

   本文件负责其余全部：md 清洗、去掉正文首个 h1、目录生成、目录滚动高亮、
   顶部阅读进度条、错误提示。

   为什么 md 用 marked + DOMPurify：
     marked 把 md 转成 HTML，但 HTML 里可能带脚本（模型输出、用户输入都不可信）；
     DOMPurify 按白名单清洗后再塞进 innerHTML。
   为什么错误信息用 textContent：
     e.message 是纯文本，用 innerHTML 反而可能把内容当标签解析 —— textContent 天然安全。
   ========================================================= */

export function mountNotePage({ load, crumbPrefix = "" }) {
  const els = {
    title: document.getElementById("postTitle"),
    meta: document.getElementById("postMeta"),
    content: document.getElementById("postContent"),
    crumb: document.getElementById("crumb"),
    progress: document.getElementById("progressBar"),
    tocList: document.getElementById("noteToc"),
    tocBox: document.getElementById("tocBox"),
  };

  // buildToc 写、observeToc 读 —— 用同一份，避免两边各查一次 DOM
  let heads = [];

  /* 顶部阅读进度条：滚到哪写到哪 */
  function updateProgress() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    const ratio = max > 0 ? (window.scrollY / max) * 100 : 0;
    if (els.progress) els.progress.style.setProperty("--p", `${ratio}%`);
  }

  /* 把 md 渲染进正文区 */
  function renderMarkdown(markdown) {
    const rawHtml = marked.parse(markdown);
    const safeHtml = DOMPurify.sanitize(rawHtml);
    els.content.innerHTML = safeHtml;

    // 页头已经显示过标题了，正文里再出现一个 h1 会重复
    const firstH1 = els.content.querySelector("h1");
    if (firstH1) firstH1.remove();

    els.content.classList.remove("note-loading");
  }

  function enhanceContent() {
    // 表格包一层，窄屏可横向滚动
    els.content.querySelectorAll("table").forEach((table) => {
      if (table.parentElement?.classList.contains("note-table")) return; // 防止重复包裹
      const wrap = document.createElement("div");
      wrap.className = "note-table";
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });

    // 链接：外链新窗口，.md 互链改成本站路由
    els.content.querySelectorAll("a[href]").forEach((link) => {
      const href = link.getAttribute("href") || "";
      if (/^https?:\/\//i.test(href)) {
        link.target = "_blank";
        link.rel = "noopener";
        return;
      }
      const m = href.match(/^(?:\.\/)?([^#/]+)\.md(#.*)?$/);
      if (!m) return;
      link.setAttribute(
        "href",
        `/notes/${encodeURIComponent(m[1])}${m[2] || ""}`,
      );
    });
  }
  /* 按正文里的 h2/h3 生成左侧目录；没有标题就把目录卡片藏起来 */
  function buildToc() {
    if (!els.tocList || !els.tocBox) return;

    heads = Array.from(els.content.querySelectorAll("h2, h3"));
    if (!heads.length) {
      els.tocBox.hidden = true;
      return;
    }

    heads.forEach((h, i) => {
      const id = "sec-" + i;
      h.id = id;

      const a = document.createElement("a");
      a.href = "#" + id;
      a.textContent = h.textContent.trim();
      a.className = "toc-item";
      if (h.tagName === "H3") a.classList.add("toc-sub");
      a.addEventListener("click", (e) => {
        e.preventDefault();
        h.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      els.tocList.appendChild(a);
    });
  }

  /* 滚动时高亮"当前正在读"的那一条目录 */
  function observeToc() {
    if (!heads.length || !els.tocList) return;

    const links = Array.from(els.tocList.children);
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          // 每次有标题进入视野，先清空所有高亮，再点亮对应的那条
          links.forEach((l) => l.classList.remove("is-active"));
          const cur = links.find((l) => l.hash === "#" + entry.target.id);
          if (cur) cur.classList.add("is-active");
        }
      },
      // 顶部留出固定导航条的高度，底部留 30% 的提前量
      { rootMargin: "-84px 0px -70% 0px" },
    );
    heads.forEach((h) => obs.observe(h));
  }

  /* 出错时：标题换成提示，正文清空，塞一行红字（纯文本，安全） */
  function showError(err) {
    if (els.title) els.title.textContent = "加载失败";
    if (!els.content) return;
    els.content.replaceChildren();
    const p = document.createElement("p");
    p.style.color = "red";
    p.textContent = err && err.message ? err.message : String(err);
    els.content.appendChild(p);
    if (els.tocBox) els.tocBox.hidden = true;
  }

  window.addEventListener("scroll", updateProgress, { passive: true });
  updateProgress(); // 首次进入（比如从锚点跳回来）也同步一次

  async function run() {
    try {
      const { title, meta, markdown } = await load();

      if (els.title) els.title.textContent = title;
      document.title = `${title} - 宝藏之地`;
      if (els.crumb)
        els.crumb.textContent = crumbPrefix
          ? `${crumbPrefix} / ${title}`
          : title;
      if (els.meta) els.meta.textContent = meta || "";

      renderMarkdown(markdown);
      enhanceContent();
      buildToc();
      observeToc();
      updateProgress();
    } catch (err) {
      showError(err);
    }
  }

  run();
}
