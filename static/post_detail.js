/* 文章详情页：只负责"怎么取一篇文章"，渲染交给 note-page.js 的通用运行时 */
import { mountNotePage } from './note-page.js';

const postId = new URLSearchParams(window.location.search).get('id');

mountNotePage({
  crumbPrefix: '我的文章',
  load: async () => {
    if (!postId) throw new Error('缺少文章 ID');

    const res = await fetch(`/api/post/${postId}`);
    if (!res.ok) throw new Error('文章不存在或加载失败');
    const post = await res.json();

    return {
      title: post.title,
      meta: `作者：${post.author} | 发布于：${
        post.created_at ? post.created_at.slice(0, 10) : '刚刚'
      }`,
      markdown: post.content,
    };
  },
});
