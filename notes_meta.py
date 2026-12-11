# notes_meta.py —— 笔记的单一真源：目录 + 公开白名单
from pathlib import Path

BASE = Path(__file__).resolve().parent
NOTES_DIR = BASE / "学习笔记"

# 只有这些笔记允许公开访问 / 被 RAG 索引；新增笔记要同时改这里，两处自动同步
NOTE_PUBLIC = {"踩坑记录", "工作日志", "进度", "反思-业务逻辑分层"}
