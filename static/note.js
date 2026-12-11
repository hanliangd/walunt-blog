import { mountNotePage } from "./note-page.js";

// 从 /notes/进度 里取名字（浏览器返回百分号编码，要解码）
const name = decodeURIComponent(location.pathname.split("/").pop() || "");

mountNotePage({
  crumbPrefix: "学习笔记",
  load: async () => {
    const res = await fetch(`/notes/${encodeURIComponent(name)}.md`);
    if (!res.ok) throw new Error("笔记不存在");
    return { title: name, meta: "", markdown: await res.text() };
  },
});
