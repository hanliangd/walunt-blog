# Walunt's Blog  ·  个人博客 + RAG知识助手

一个从零手写的全栈项目：**原生JS前端 + FastAPI后端**，

聊天接deepseek（SSE流式），并把自己的文章/笔记向量化后做成检索增强（RAG），

回答时**带来源引用，点开就是原文**。

> 🌟 如果你觉得这个项目有意思，欢迎点个 Star ⭐️！

---

## 界面预览

| AI 对话（带 RAG 引用）                                                              | 博客文章列表                                                               |
|:-----------------------------------------------------------------------------------:|:--------------------------------------------------------------------------:|
| <img title="" src="static/img/chat_rag.png" alt="" data-align="center" />           | <img title="" src="static/img/post_list.png" alt="" data-align="center" /> |
| Markdown 编辑器（实时预览）                                                         | 文章阅读页（自动 TOC）                                                     |
| <img title="" src="static/img/editor.png" alt="" width="228" data-align="center" /> | <img title="" src="static/img/reading.png" alt="" data-align="center" />   |

---

## 核心功能

### AI对话模块(RAG)

- **SSE 流式对话**：接入 DeepSeek，打字机效果，支持多会话切换与侧边栏历史管理。
- **RAG 检索增强**：提问时自动检索向量库（Chroma），将相关的本地笔记注入上下文。
- **来源引用追溯**：AI 回答下方生成带编号的引用徽章，点击直接新开标签页跳转到对应原文。
- **自动生成标题**：利用大模型自动总结首轮对话，生成左侧会话列表标题。

### 博客系统模块

- **原生 Markdown 创作**：无框架手写编辑器，支持工具栏快捷插入、实时解析预览、字数统计。
- **文章渲染与防护**：前端 `marked` 解析 + `DOMPurify` 防 XSS，自动提取 `h2/h3` 生成侧边阅读目录。
- **全站安全**：Argon2 密码哈希、手写 Session Cookie 鉴权、滑动窗口限流器、严格的接口越权拦截（404 防枚举）。

---

## 系统架构

```mermaid
flowchart TD
    B["浏览器 · 原生 JS（无框架）<br/>chat.html · post.html · create_post.html"]
    API["FastAPI · main.py<br/>Session 鉴权 / 文章 CRUD / 越权校验 / 限流<br/>/api/chat/stream · SSE 流式 + 引用透传"]
    DB[("SQLite<br/>博客 / 会话 / 用户")]
    LLM["DeepSeek<br/>流式回答"]
    VEC[("Chroma<br/>103 块 · 1024 维")]
    DOC["本地文章 / 学习笔记"]
    EMB["百炼 text-embedding-v3"]
    B -- "fetch / SSE" --> API
    API --> DB
    API --> LLM
    API -- "检索 top-3" --> VEC
    DOC --> EMB
    EMB -- "离线：python rag_index.py" --> VEC
```

---

## 快速开始

### 1.环境准备

确保你安装了Python 3.10+。克隆项目并安装依赖：

```bash
git clone https://github.com/hanliangd/walunt-blog.git
cd walunt-blog
```

建虚拟环境（**别装进系统 Python**）：

```bash
python -m venv .venv
```

激活它——**Windows PowerShell**：

```powershell
.\.venv\Scripts\Activate.ps1
```

> 如果报「禁止运行脚本」，改用 `.\.venv\Scripts\activate.bat`， 或者干脆不激活，直接用虚拟环境里的解释器（下面所有 `python`/`uvicorn` 都换成这个）：
>
> ```powershell
> .\.venv\Scripts\python.exe -m pip install -r requirements.txt
> .\.venv\Scripts\python.exe -m uvicorn main:app --reload`
> ```

**macOS / Linux**：

```bash
source .venv/bin/activate
```

确认提示符前面出现了 `(.venv)`，然后装依赖:

```bash
pip install -r requirements.txt
```

### 2.配置环境变量

复制 `.env.example` 文件并重命名为 `.env`，填入你自己的 API Key：

```bash
cp .env.example .env
```

> Windows 用户如果 `cp` 命令不生效，换成 `copy .env.example .env`

需要配置的变量：

- `MydeepseekKey`: DeepSeek API Key（用于对话）

- `MyDashscopeKey`: 阿里云百炼 API Key（用于文本转向量）

### 3.初始化数据库与索引

```bash
python -c "from models import init_db; init_db()"
```

*(说明：`models.py` 不再在导入时自动建表，需要显式调用 `init_db()` 生成空数据库。已有 `blog.db` 的项目不需要重复执行。)*

```
python rag_index.py
```

*(说明：运行后会自动生成.chroma文件夹或者更新文件夹里的索引文件，你会看到类似于**写完：84块**的运行结果，初始或者笔记文章更新时都启动一次)*

### 4.启动服务

```bash
uvicorn main:app --reload
```

打开浏览器访问 http://127.0.0.1:8000/static/login.html 即可

> 注册接口默认关闭（`ALLOW_REGISTER=0`）。需要本地创建账号时，应先在 `.env.local` 中显式开启，完成注册后再关闭；线上不要长期开放注册。

### 5.运行测试

安装开发依赖：

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

运行完整测试：

```powershell
python -m pytest -q
```

测试使用独立临时 SQLite，不会写入真实 `blog.db`。

## 技术栈

- **后端**：FastAPI,SQLAlchemy 2.0，SQLite，Pydantic,httpx

- **前端**：原生 HTML / CSS / JS (无框架), marked.js, DOMPurify

- **AI & 向量**：DeepSeek API (SSE), 阿里云百炼 text-embedding-v3, ChromaDB

- **安全**：Argon2 (密码哈希), Session Cookie, 自定义限流器

---

## 项目结构

```text
main.py          # 路由与 API 入口
models.py        # ORM 模型 + 显式 init_db()
security.py      # Argon2 密码哈希
dependencies.py  # 认证依赖 (Session)
rate_limit.py    # 滑动窗口限流器
rag.py           # 检索逻辑（请求时实时调用）
rag_index.py     # 离线建索引脚本（切块+向量化）
tests/           # pytest 测试与隔离夹具
static/          # 原生前端 HTML/CSS/JS
学习笔记/         # 我的踩坑与开发记录
```

---

## 我写过的东西

- [我给自己的博客做了 6 组提示注入测试，2 组成功了]

- [聊天页从「单会话」改成「多会话」——侧边栏 + 切换 + 新建]

- [从列表到 Markdown 编辑器：原生 JS 全栈踩坑实录]

---

## 已知限制

- 目前为单用户场景设计，未做完整的 SaaS 级多租户数据隔离。

- RAG 索引更新为手动触发脚本（尚未实现发文章自动触发增量索引）。

- 已部署到阿里云轻量服务器；ICP 备案于 2026-11-18 通过，DNS 与 HTTPS 仍待配置，公安联网备案待办理。
