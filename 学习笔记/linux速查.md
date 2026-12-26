# Linux 速查（只管我这台服务器）

> **用法：不要从头读。按 `Ctrl+F` 搜你要做的事。**
>
> 场景固定：一台阿里云 Ubuntu 24.04，只跑一个服务（`walunt.service`），代码在 `/opt/walunt`。
> 所有例子都是我真用过的路径和名字。

---

## 🥇 最常用的 5 个（80% 的时间只用到这 5 个）

| 命令 | 例子 | 干什么 |
|---|---|---|
| `systemctl status` | `systemctl status walunt` | 服务活着吗、最近几条日志 |
| `systemctl restart` | `systemctl restart walunt` | **改完 `.py` 就敲这个** |
| `tail -f` | `tail -f /var/log/walunt.log` | 实时看日志（`Ctrl+C` 退出看） |
| `journalctl -u` | `journalctl -u walunt -n 50 --no-pager` | 服务为什么起不来 |
| `curl -o /dev/null -w` | `curl -o /dev/null -w "%{http_code}\n" http://127.0.0.1/` | 服务能响应吗（只要状态码） |

---

## 📁 文件和目录

| 命令 | 例子 | 干什么 |
|---|---|---|
| `ls` | `ls /opt/walunt` | 目录里有什么 |
| `ls -l` | `ls -l /opt/walunt` | 带权限/大小/时间 |
| `ls -lh` | `ls -lh /opt/walunt/static/img` | 大小用人看得懂的单位（M/G） |
| **`ls -la`** | `ls -la /opt/walunt` | **连隐藏文件一起看**（`.env` / `.venv` / `.chroma` 都是隐藏的，不加 `-a` 看不到 ✗） |
| **`ls -lA`** | `ls -lA /opt/walunt` | 同上，但不显示 `.` 和 `..`（**一般用这个**） |
| `ls -ld` | `ls -ld /opt/walunt` | 看**目录本身**，不列内容 |
| `cd` | `cd /opt/walunt` | 进目录 |
| `pwd` | `pwd` | 我现在在哪个目录 |
| `mkdir` | `mkdir /opt/backup/daily` | 建一个目录；父目录不存在会报错 |
| `mkdir -p` | `mkdir -p /opt/backup/daily` | 建多层目录，父目录不存在也一并建；已存在不报错 |
| `install -d` | `install -d -m 700 -o root -g root /opt/backup/daily` | 建目录并一次设好权限、属主、属组（B5 用它建 `daily/`） |
| `install 文件` | `install -o walunt -g walunt -m 644 /tmp/pkg/main.py /opt/walunt/main.py` | 覆盖单个文件，同时设好属主、属组和权限；比先 `cp` 再 `chown` 少两步 |
| `touch` | `touch /var/log/walunt-backup.log` | 新建空文件，或只更新已有文件的时间；不写内容 |
| `cat` | `cat /opt/walunt/.env` | 看小文件全部内容 |
| `tail -n 50` | `tail -n 50 /var/log/walunt.log` | 看最后 50 行 |
| `tail -f` | `tail -f /var/log/walunt.err.log` | 实时跟（`Ctrl+C` 只退出看，不影响服务） |
| `head -n 20` | `head -n 20 /opt/walunt/requirements.txt` | 看前 20 行 |
| `grep` | `grep -i error /var/log/walunt.log` | 在文件里搜关键字 |
| `find` | `find /opt/backup/daily -maxdepth 1 -name 'blog-*.db'` | 按条件找文件；先只打印，确认后再考虑删除 |
| `find -printf` | `find /tmp/walunt-music-20261226 -maxdepth 4 -type f -printf '%P\n' \| sort` | 检查 staging 结构；`%P` 只显示相对 staging 根目录的路径 |
| `cp` | `cp /opt/walunt/.env /opt/walunt/.env.bak` | 复制普通文件（**改配置前先备份**）；不要用 `cp blog.db` 当数据库备份 |
| `cp -r` | `cp -r /opt/walunt/学习笔记 /tmp/notes-copy` | 复制目录（目录不加 `-r` 会报错或漏文件） |
| `cp -a` | `cp -a /etc/nginx/sites-available/walunt /root/walunt.nginx.bak` | 归档式复制：保留权限、时间等，适合配置快照 |
| `cp -a 源/. 目标/` | `cp -a /tmp/walunt-music-20261226/static/music/. /opt/walunt/static/music/` | 只复制源目录里面的内容到已有目录；`/.` 避免套成 `music/music/` |
| `mv` | `mv /opt/walunt/a.txt /opt/walunt/b.txt` | 改名 / 移动 |
| `rm -rf` | `rm -rf /opt/walunt/testvenv` | 删目录（**先 `ls` 确认路径**） |
| `du -sh` | `du -sh /opt/walunt` | 这个目录占多大 |
| `df -h` | `df -h /` | 磁盘还剩多少 |
| `stat` | `stat -c '%A %U:%G %s %n' /opt/backup/daily/blog-*.db` | 精确看权限、属主、大小、时间 |

---

## 🔐 权限

| 命令 | 例子 | 干什么 |
|---|---|---|
| `chmod 600` | `chmod 600 /opt/walunt/.env` | **密钥文件**：只有属主能读写 |
| `chmod 644` | `chmod 644 /opt/walunt/static/index.html` | 普通文件：谁都能读 |
| `chmod 755` | `chmod 755 /opt/walunt/scripts` | 目录 / 可执行 |
| `chmod 700` | `chmod 700 /usr/local/sbin/walunt-backup.py` | 只有属主能读、写、执行（脚本 / 私有目录） |
| `chown` | `chown root:root /usr/local/sbin/walunt-backup.py` | 改属主:属组（备份脚本归 root） |
| `chown -R` | `chown -R walunt:walunt /opt/walunt/.chroma` | 递归改整个目录；**先确认路径和属主** |
| `ls -l`（验证） | `ls -l /opt/walunt/.env` | 应显示 `-rw-------` |

**三位数字怎么读**：`4=读 2=写 1=执行`

```
 6 0 0
 │ │ └─ 其他人: 0 = 无权限
 │ └─── 同组  : 0 = 无权限
└───── 属主  : 6 = 读写
```

**B5 备份的权限组合：**

| 对象 | 权限 | 为什么 |
|---|---|---|
| `/opt/backup/daily/`（目录） | `700` | 只有 root 能进入和列出内容；目录的 `x` 位是“能进入”的意思 |
| `/usr/local/sbin/walunt-backup.py`（脚本） | `700` | root 能运行；其他人不能改脚本 |
| `blog-YYYY-MM-DD.db`（数据） | `600` | 只有 root 能读写；数据文件不需要执行权限 |
| `/var/log/walunt-backup.log`（日志） | `600` | 备份日志只给管理员看 |

`umask 077` 是给**之后新建的文件**设默认权限：文件默认变成 600，目录默认变成 700。它不会改变已经存在的文件，所以脚本里 `umask` 之外再写一句 `os.chmod(tmp, 0o600)` 是把最终备份文件的权限钉死；目录和脚本本身仍要单独用 `chmod` / `install -m` 设置。

---

## 📦 装软件

| 命令 | 例子 | 干什么 |
|---|---|---|
| `apt update` | `apt update` | 更新软件源索引（装东西前先跑） |
| `apt install -y` | `apt install -y python3-venv unzip` | 装包，`-y` 自动确认 |
| `apt list --installed` | `apt list --installed \| grep unzip` | 装了吗 |
| `pip install -r` | `/opt/walunt/.venv/bin/pip install -r /opt/walunt/requirements.txt -i https://mirrors.aliyun.com/pypi/simple` | 装 Python 依赖（用虚拟环境的 pip + 阿里云镜像） |

---

## ⚙️ 后台服务（systemctl）

> `systemctl` = Linux 版的「Windows 服务管理器」。**一个词 + 几个动作。**

| 命令 | 例子 | 干什么 |
|---|---|---|
| `status` | `systemctl status walunt --no-pager -l` | 活着吗 + 最近日志（**排查第一站**） |
| `start` | `systemctl start walunt` | 启动 |
| `stop` | `systemctl stop walunt` | 停止 |
| `restart` | `systemctl restart walunt` | 重启（**改完 `.py` 必须做**） |
| `enable` | `systemctl enable walunt` | 开机自启（本质：建一个符号链接） |
| `disable` | `systemctl disable walunt` | 取消自启 |
| `is-active` | `systemctl is-active walunt` | 只输出 `active` / `inactive` |
| `is-enabled` | `systemctl is-enabled walunt` | 只输出 `enabled` / `disabled` |
| `daemon-reload` | `systemctl daemon-reload` | **改过 `.service` 文件必须跑** |
| `list-units` | `systemctl list-units --type=service --state=running` | 现在都在跑什么服务 |
| `systemctl cat` | `systemctl cat walunt` | 打印最终生效的 unit 文件，比直接 `cat /etc/...` 更接近 systemd 实际读取内容 |
| `sleep` | `systemctl start walunt && sleep 8 && systemctl is-active walunt` | 启动后等 8 秒再检查；uvicorn 导入依赖需要几秒，立即查容易误判 |

**服务文件在哪**：`/etc/systemd/system/walunt.service` ✓
**看它写了什么**：`cat /etc/systemd/system/walunt.service`

---

## ⏰ cron 定时任务

| 命令 | 例子 | 干什么 |
|---|---|---|
| `crontab -e` | `crontab -e` | 编辑 root 的定时任务（第一次会问编辑器，选 `1` nano） |
| `crontab -l` | `crontab -l` | 列出 root 当前的定时任务 |
| `systemctl is-active cron` | `systemctl is-active cron` | cron 守护进程在不在跑（应为 `active`） |
| `tail -n 20` | `tail -n 20 /var/log/walunt-backup.log` | 看备份脚本通过 cron 跑出来的输出 |

时间格式（root 的 crontab 里**不写用户名**）：

```text
分 时 日 月 周  命令
30 3  *  *  *  /opt/walunt/.venv/bin/python /usr/local/sbin/walunt-backup.py >> /var/log/walunt-backup.log 2>&1
```

- `30 3 * * *` = 每天 03:30
- cron 的环境非常干净（PATH 很短）；**Python、脚本、输出文件都写绝对路径**
- `>>` 是追加日志，`2>&1` 是把错误输出也接到同一个日志
- 验证定时真的会跑：临时改成 `*/2 * * * *`（每 2 分钟），等 2–3 分钟看日志和文件时间；验证完**改回** `30 3 * * *`
- `crontab -e` 改的是 `/var/spool/cron/crontabs/root`，这个文件由 crontab 命令管，不要直接编辑

---

## 📜 logrotate（日志轮转）

| 命令 | 例子 | 干什么 |
|---|---|---|
| `logrotate -d` | `logrotate -d /etc/logrotate.d/walunt` | **只调试**，打印“会不会转”，不实际改文件 |
| `logrotate -v -f` | `logrotate -v -f /etc/logrotate.d/walunt` | **真正强制轮转一次**并打印过程（`-f` 忽略今天是否已转过） |
| `ls` | `ls -lh /var/log/walunt*.log*` | 看归档文件和当前日志是否变小 |
| `systemctl list-timers` | `systemctl list-timers --all \| grep logrotate` | 看系统 logrotate 定时器上次/下次时间 |
| `cat` | `cat /etc/logrotate.conf` / `cat /etc/logrotate.d/nginx` | 看全局默认值和系统自带规则 |
| `grep` | `grep walunt /var/lib/logrotate/status` | 看状态文件里上次轮转时间 |

- 配置放 `/etc/logrotate.d/walunt`；全局默认在 `/etc/logrotate.conf`；系统 timer 会自动读，**不用配 cron**
- `/var/log` 是组可写目录：walunt 配置里要写 `su root adm`，否则单测时会被安全策略跳过
- `walunt.log`/`.err.log` 是 systemd `append:` 持有的 fd，用 `copytruncate`（进程不用重启）；nginx 用自己的 `create` + `nginx rotate`
- 轮转后当前日志是 0 字节正常；访问网站确认新行又出现、`systemctl is-active walunt` = active
- logrotate 输出括号里的 PID 是 logrotate 自己的，不是 uvicorn

---

## 🔍 排查

| 命令 | 例子 | 干什么 |
|---|---|---|
| `journalctl -u` | `journalctl -u walunt -n 50 --no-pager` | 看服务日志（**起不来就看这个**） |
| `journalctl -f` | `journalctl -u walunt -f` | 实时跟服务日志 |
| `ss -lntp` | `ss -lntp \| grep :80` | 谁在监听 80 端口 |
| `ps aux` | `ps aux \| grep uvicorn` | 有没有 uvicorn 进程 |
| `pkill -f` | `pkill -f "uvicorn main:app"` | 杀掉匹配的进程 |
| `who` | `who` | 谁登录着 |
| `last` | `last -5` | 最近 5 次登录 |
| `uptime` | `uptime` | 开机多久 + 负载 |

**排查顺序（记住这个顺序就够）**：

```
① curl 127.0.0.1 → 应用活着吗
    ├─ 成功 → 问题在防火墙 / 外网 ✗
    └─ 失败 → ②
② ss -lntp | grep :80 → 有人听吗
    ├─ 没人 → 服务没起 → ③
    └─ 有人 → 应用内部报错 → ③
③ journalctl -u walunt -n 50 → 具体错误
```

---

## 🌐 测接口

| 命令 | 例子 | 干什么 |
|---|---|---|
| `curl -I` | `curl -I http://127.0.0.1/` | 只看响应头（含状态码） |
| `curl -o /dev/null -w` | `curl -o /dev/null -w "%{http_code}\n" http://127.0.0.1/` | 只要状态码（**最常用**） |
| `curl -s` | `curl -s http://127.0.0.1/api/post \| head -c 300` | 看返回内容前 300 字节 |
| `curl -fsS` | `curl -fsS https://walunt.com/api/music` | `-f` 遇 4xx/5xx 失败；`-s` 静默进度；`-S` 保留网络错误，适合脚本验收 |
| `curl -x` | `curl -I -x http://127.0.0.1:7897 https://github.com` | 走代理测（本机调 GitHub 用） |

**状态码速记**：`200` 正常 ✓ `307` 重定向 ✓ `404` 路径不对 ✗ `401` 没登录 ✗ `500` 后端炸了 ✗ `000` **连不上**（服务没起 / 端口没开）

---

## 🗜️ 打包 / 解压

| 命令 | 例子 | 干什么 |
|---|---|---|
| `tar -xzf -C` | `tar -xzf /opt/walunt/walunt.tar.gz -C /opt/walunt` | 解 tar.gz（**大写 C** 是目标目录） |
| `tar -xzf`（先 `cd`）| `cd /opt/walunt && tar -xzf notes.tar.gz` | 等价写法：**先切目录就不用 `-C`** ✓ |
| `tar -xf -C` | `tar -xf /tmp/walunt-music-20261226.tar -C /tmp/walunt-music-20261226` | 解**不压缩**的 `.tar`；音乐部署包没有再 gzip |
| `tar -czf` | `tar -czf /tmp/img.tar.gz -C /opt/walunt/static img` | 打 tar.gz |
| `tar -tzf` | `tar -tzf /opt/walunt/walunt.tar.gz \| head -20` | 不解压，先看里面有什么 |
| `unzip -o -d` | `unzip -o /opt/walunt/chroma.zip -d /opt/walunt` | 解 zip（**小写 d** 是目标目录） |
| `unzip -l` | `unzip -l /opt/walunt/chroma.zip` | 不解压，看列表 |

> ⚠️ **`-C` 和 `-d` 别记混**：`tar` 用大写 `-C`，`unzip` 用小写 `-d`。

---

## 🚀 部署切换（音乐模块实录）

| 命令 | 例子 | 干什么 |
|---|---|---|
| `runuser -u` | `runuser -u walunt -- /bin/bash -lc 'cd /opt/walunt && .venv/bin/python -m alembic upgrade head'` | 以 `walunt` 身份运行命令；`--` 后面是被执行命令，适合让迁移/导入创建的数据库文件仍属于 `walunt` |
| Alembic current | `runuser -u walunt -- /bin/bash -lc 'cd /opt/walunt && .venv/bin/python -m alembic current'` | 查当前迁移版本；版本显示 head 不等于表一定存在，建表迁移还要查表 |
| Alembic upgrade | `runuser -u walunt -- /bin/bash -lc 'cd /opt/walunt && .venv/bin/python -m alembic upgrade head'` | 执行未应用的迁移 |
| 批量导入曲目 | `runuser -u walunt -- /bin/bash -lc 'cd /opt/walunt && .venv/bin/python scripts/seed_music.py'` | 运行音乐导入脚本；脚本会检查静态素材文件并新增/更新 `music_tracks` |
| `install -d` 建空目录 | `install -d -o walunt -g walunt -m 755 static/music scripts` | 部署前先建新目录并设好属主/权限 |
| `install` 覆盖文件 | `install -o walunt -g walunt -m 644 /tmp/stage/main.py /opt/walunt/main.py` | 覆盖单个文件同时定型权限和属主 |

部署依赖顺序：**备份 DB → 停服务 → 素材/模型/迁移/脚本 → `alembic upgrade head` → 导入数据 → `main.py`/模板/CSS/JS → 启动 → `curl -fsS` 验证**。

---

## ✏️ 改文件

| 命令 | 例子 | 干什么 |
|---|---|---|
| `nano` | `nano /etc/systemd/system/walunt.service` | 最简单编辑器（`Ctrl+O` 保存 → `Enter` → `Ctrl+X` 退出） |
| `nano` 搜索 | `nano` 里按 `Ctrl+W` 输入关键词 | 在文件里搜 |
| `touch` | `touch /var/log/walunt-backup.log` | 新建空文件，或只更新已有文件的时间；不写内容 |
| `echo >` | `echo "PORT=80" > /opt/walunt/.env.test` | 把一行写进文件（**会清空原文件** ✗） |
| `echo >>` | `echo "one line" >> /tmp/notes.txt` | 追加一行到文件末尾 |
| `cat >` | `cat > /tmp/notes.txt <<'EOF'` … `EOF` | 覆盖写入多行；结束的 `EOF` 必须顶格 |
| `cat >>` | `cat >> /opt/walunt/.env <<'EOF'` … `EOF` | 追加内容到文件末尾 |
| `tee` | `echo "one line" \| tee /tmp/notes.txt` | 同时显示到屏幕并覆盖写入文件 |
| `tee -a` | `echo "one line" \| tee -a /tmp/notes.txt` | 同时显示并追加 |
| `sed -i` | `sed -i 's/旧文本/新文本/' /path/file` | 直接改文件内容；**先 `cp` 备份，改完再看 diff 或文件** |
| `sed -i` 换分隔符 | `sed -i 's#index修改版.css?v=20261113-3#index修改版.css?v=20261226-1#' templates/index.html` | 旧文本含 `/` 时可用 `#` 当分隔符，省掉反斜杠转义 |

> SSH 里粘贴多行 `cat > … <<'EOF'` 容易出错（之前 heredoc 误进过 Python REPL）。改配置/脚本优先用 `nano`；先看提示符 `#` 还是 `>>>`。

### 复制 vs 备份 SQLite

| 方式 | 例子 | 什么时候能用 |
|---|---|---|
| `cp` | `cp /opt/walunt/blog.db /tmp/blog.db` | 只在**没有进程写**、或普通静态文件时；正在运行的数据库可能复制到不一致的中间状态 |
| Python `src.backup(dst)` | `sqlite3.connect(...).backup(...)` | **在线备份 SQLite 的正确方式**；数据库继续被应用写入也能拿到一致快照（B5 脚本用这个） |
| `sqlite3` CLI `.backup` | `sqlite3 /opt/walunt/blog.db ".backup '/tmp/blog.db'"` | 同样走 SQLite 备份 API；机器上装了 `sqlite3` 才能用 |

`cp` 是文件系统层面的按字节复制；SQLite 备份 API 会通过数据库的锁/备份机制拷出一份可独立打开的数据库。**每日备份不要用 `cp blog.db`。**

---

## 🧰 杂项

| 命令 | 例子 | 干什么 |
|---|---|---|
| `history` | `history \| grep tar` | 我以前敲过什么（**救命的**） |
| `Ctrl+R` | （在终端里直接按）| 反搜历史命令（**最实用**） |
| `date` | `date` | 服务器现在几点 |
| `free -h` | `free -h` | 内存还剩多少 |
| `top` | `top`（按 `q` 退出） | 哪个进程吃 CPU |
| `clear` | `clear` | 清屏 |
| `exit` | `exit` | 断开 ssh |

---

## 🚨 出事了按这个走

| 现象 | 先敲什么 |
|---|---|
| 手机打不开网站 | `systemctl status walunt --no-pager -l` |
| 服务 `failed` | `journalctl -u walunt -n 50 --no-pager` |
| 页面 500 | `tail -50 /var/log/walunt.err.log` |
| 反复重启 | `journalctl -u walunt -n 100 --no-pager` 找 `Scheduled restart` |
| 提示"服务配置错误" | `ls -l /opt/walunt/.env`（权限）+ 确认 `WorkingDirectory` |
| 磁盘满 | `df -h /` → `du -sh /var/log/*`（日志可能涨很大） |
| RAG 检索总是空 | `ls -d /opt/walunt/.chroma`（向量库目录在不在） |

---

## 📝 三条心法

1. **不背命令，记"我要干什么"** ✓ 想清楚意图，命令搜一下就有。
2. **手动改完 `.py` 一定 `systemctl restart`** ✓ 改 `static/` 不用重启。
3. **改任何配置文件之前先 `cp` 备份** ✓ `cp x x.bak` 比后悔便宜。
