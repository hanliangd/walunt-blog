# B6a：nginx 反向代理 + uvicorn 降权实录

> 日期：2026-12-15（周二）晚
> 操作：韩梁在服务器上执行；AI 给方案、命令和判据
> 环境：阿里云轻量 Ubuntu 24.04 · 代码 `/opt/walunt` · systemd 服务 `walunt`
> 相关：[部署手册(阿里云轻量 · Ubuntu24.04).md](部署手册(阿里云轻量 · Ubuntu24.04).md) 9.2 · [进度.md](进度.md) · [工作日志.md](工作日志.md)

## 0. 现状与结论

### 0.1 改之前

- 代码在 `/opt/walunt`，没有 `.git`，上线靠本地 scp。
- systemd 单元 `walunt.service`：

  ```ini
  User=root
  ExecStart=/opt/walunt/.venv/bin/python -m uvicorn main:app --host 0.0.0.0 --port 80
  ```

- uvicorn 以 root 直接监听 80，应用层一旦 RCE 就是 root。
- 域名解析已就绪（2026-12-15 实测）：
  `walunt.com`、`www.walunt.com` 都 → `139.224.251.149`。
- ICP 备案 2026-11-18 通过，备案号 `皖ICP备2026041842号`。

### 0.2 重要：线上代码是旧版本

**韩梁确认：从 B1 开始就没再碰过服务器。** 所以这次 B6a 时：

| | 内容 |
|---|---|
| 线上（服务器） | B1 之前的旧版：静态 html 页面，**没有用 Jinja2 模板** |
| 本地 `git` | HEAD `960720d`，已包含 B1 测试、B2/B2.5 模板、RAG 修复、B3 Alembic，**全部未部署** |

因此日志里 `/static/index.html` 仍返回 200，**不是 B6a 引入的问题，也不是“遗留文件”**，而是线上本来就跑着旧静态版。

> ⚠️ B6a 只改“服务器怎么跑”，与页面由谁渲染无关；但部署新版本时，这些旧静态页不会自己消失，见 §6。

### 0.3 改之后

```
浏览器 → walunt.com:80 → nginx（master 是 root，worker 是 www-data）
                         └→ 127.0.0.1:8000 → uvicorn（以 walunt 用户运行）
```

**本次核心验收结果（传输层）**：

- nginx 监听 `0.0.0.0:80`；uvicorn 只监听 `127.0.0.1:8000`
- uvicorn 进程用户是 **walunt**（不是 root）
- `http://walunt.com/`、`www.walunt.com`、`139.224.251.149` 都返回 307
- 公网访问 `:8000` 失败（超时，000）
- 响应头 `Server: nginx`，没有版本号
- 浏览器实测：页面/文章能看，`/chat` 流式回答正常（旧版页面上验证）

## 1. 为什么这样改

| 设计 | 原因 |
|---|---|
| nginx 占 80，uvicorn 退到 8000 | Linux 1024 以下端口只有 root 能绑；让 nginx 这个成熟的“门卫”去占用特权端口 |
| uvicorn 只绑 `127.0.0.1` | 8000 不对公网开放，只有本机 nginx 能访问；公网只能走 80 |
| 应用用非 root 用户 `walunt` | 应用被攻破时也拿不到 root，只能读写自己的目录和数据库 |
| nginx master root / worker www-data | nginx 正常设计：master 负责绑端口和管理，真正处理请求的 worker 降权 |
| `proxy_set_header Host / X-Real-IP / X-Forwarded-For / X-Forwarded-Proto` | 让后端知道用户访问的域名、真实 IP 和协议，而不是看到的 127.0.0.1 |
| uvicorn `--proxy-headers --forwarded-allow-ips 127.0.0.1` | 只信任本机 nginx 传来的代理头 |
| 对 `/api/chat/stream` 单独 `proxy_buffering off` + `proxy_read_timeout 3600s` | SSE 必须逐块转发，不能被 nginx 攒批；长回答不能 60 秒被掐 |
| `server_tokens off` + `proxy_hide_header Server` | 隐藏 nginx 版本号，也不向后传 uvicorn 的 Server 头 |

> 注意：降权不是沙箱。`walunt` 进程仍能读自己的 `.env`、写 `blog.db`、写 `.chroma`；这是必须的。

## 2. 完整操作流程

以下命令都在服务器上以 root 执行。

### 2.0 备份

```bash
cp /etc/systemd/system/walunt.service /root/walunt.service.before-b6a
mkdir -p /opt/backup

/opt/walunt/.venv/bin/python - <<'PY'
import sqlite3
src = sqlite3.connect('/opt/walunt/blog.db')
dst = sqlite3.connect('/opt/backup/blog-pre-b6a-20261215.db')
with dst:
    src.backup(dst)
dst.close(); src.close()
print("ok")
PY
```

- systemd 单元备份在 `/root/walunt.service.before-b6a`
- 数据库备份在 `/opt/backup/blog-pre-b6a-20261215.db`
- 用 `sqlite3.Connection.backup()` 在线备份；服务运行中直接 `cp blog.db` 可能拷到写到一半的状态
- 备份脚本第一次执行成功输出 `ok`；第二次粘贴时误入 Python REPL，见 §3 错误 1

> 更稳的单行等价写法（以后不想用 heredoc 时）：

```bash
/opt/walunt/.venv/bin/python -c "import sqlite3; s=sqlite3.connect('/opt/walunt/blog.db'); d=sqlite3.connect('/opt/backup/blog-pre-b6a-20261215.db'); s.backup(d); d.close(); s.close(); print('ok')"
```

### 2.1 停服务、安装 nginx

```bash
systemctl stop walunt

apt-get update && apt-get install -y nginx
ls -l /etc/nginx/sites-enabled/
```

- **必须先停 walunt**：否则 nginx 安装后自动启动会抢 80，报 `Address already in use`
- 安装的 nginx 版本是 `1.24.0-2ubuntu7.23`
- 此时 nginx 默认站点还在生效，访问还是默认欢迎页，正常

### 2.2 写站点配置并启用

```bash
nano /etc/nginx/sites-available/walunt
```

写入 `/etc/nginx/sites-available/walunt`：

```nginx
server {
    listen 80;
    server_name walunt.com www.walunt.com;
    server_tokens off;

    proxy_hide_header Server;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /api/chat/stream {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 3600s;
        gzip off;
    }
}
```

启用并测试：

```bash
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/walunt /etc/nginx/sites-enabled/walunt
ls -l /etc/nginx/sites-enabled/

nginx -t
systemctl reload nginx

curl -sI http://127.0.0.1/ | head -n 3
```

**关键机制**：

- `/etc/nginx/sites-available/` 只是草稿仓库，nginx **不读它**；`/etc/nginx/nginx.conf` 里的 `include /etc/nginx/sites-enabled/*;` 才真正加载配置
- 必须 `ln -sf` 到 `sites-enabled/`，并删掉默认站点的软链
- 此时访问应看到 **502 Bad Gateway**：nginx 已经把请求转到 8000，但 walunt 还停着。这是正常的中间状态
- `listen 80;` 只监听 IPv4；如果 `ss` 里还有 `[::]:80`，说明默认站点未删（默认站点有 `listen [::]:80`）

### 2.3 建系统用户、交权限

```bash
id walunt || useradd --system --user-group --no-create-home --shell /usr/sbin/nologin walunt

chown -R walunt:walunt /opt/walunt
chmod 600 /opt/walunt/.env

touch /var/log/walunt.log /var/log/walunt.err.log
chown walunt:walunt /var/log/walunt.log /var/log/walunt.err.log

ls -ld /opt/walunt /opt/walunt/blog.db /opt/walunt/.chroma /opt/walunt/.env
```

- `useradd --system`：系统用户；`nologin` 禁止登录；`--no-create-home` 不需要家目录
- `chown -R`：应用降权后要能读 `.env`、写 `blog.db`、写 `.chroma`（RAG）、写 `__pycache__`
- `.env` 保持 600（只属主可读写）
- 当时实测属主：`walunt walunt`，包括 `blog.db`（176128 字节）、`.chroma`、`.env`
- 漏了权限的典型症状：502 + 日志里 `attempt to write a readonly database` / `PermissionError`

### 2.4 修改 systemd 单元

```bash
nano /etc/systemd/system/walunt.service
```

改完后的完整内容：

```ini
[Unit]
Description=Walunt Blog
After=network.target

[Service]
Type=simple
User=walunt
Group=walunt
WorkingDirectory=/opt/walunt
EnvironmentFile=/opt/walunt/.env
ExecStart=/opt/walunt/.venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000 --proxy-headers --forwarded-allow-ips 127.0.0.1
Restart=always
RestartSec=3
StandardOutput=append:/var/log/walunt.log
StandardError=append:/var/log/walunt.err.log

[Install]
WantedBy=multi-user.target
```

关键改动只有三行：

- `User=root` → `User=walunt`（并加 `Group=walunt`）
- `--host 0.0.0.0 --port 80` → `--host 127.0.0.1 --port 8000`
- 增加 `--proxy-headers --forwarded-allow-ips 127.0.0.1`（信任本机 nginx 的代理头）

`EnvironmentFile` 由 systemd 以 root 读取，不受 600 权限影响；`WorkingDirectory` 必须是 `/opt/walunt`。

### 2.5 启动

```bash
systemctl daemon-reload
systemctl start walunt
systemctl status walunt --no-pager
```

启动后立即验证（见 §3 错误 4，需等几秒）：

```bash
sleep 5
systemctl status walunt --no-pager
ss -ltnp | grep -E ':(80|8000)\b'
ps -eo user,pid,cmd | grep '[u]vicorn'
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8000/
tail -n 30 /var/log/walunt.err.log
tail -n 30 /var/log/walunt.log
```

本次实测（20:05 启动）：

```text
walunt.service - Walunt Blog
Active: active (running) since Tue 2026-12-15 20:05:57 CST
Main PID: 171466 (python)
LISTEN 0 511 0.0.0.0:80      nginx
LISTEN 0 2048 127.0.0.1:8000 python(pid=171466)
walunt 171466 /opt/walunt/.venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8000 ...
307
```

## 3. 这次实际遇到的错误与修复

### 错误 1：备份脚本第二次粘贴进了 Python REPL

- **现象**：屏幕出现 `>>>`；`with dst:` 报 `SyntaxError: invalid syntax`；随后 `print("ok")` 打印 ok
- **原因**：交互式 SSH 终端里粘贴多行 heredoc 时，结束标记 `PY` 没被 shell 正确接收，Python 启动成了交互解释器；`with` 代码块在 REPL 里需要空行结束
- **修复**：在 `>>>` 输入 `exit()` 回车回到 shell；第一遍备份其实已经成功（输出过 `ok`），没有丢数据
- **教训**：
  - 看提示符：`root@...#` 是 bash，`>>>` 是 Python
  - 多行配置优先用 `nano`，不要靠粘贴 heredoc
  - 备份用 §2.0 的单行 `python -c` 版本更稳

### 错误 2：nginx 只显示默认欢迎页（站点没启用）

- **现象**：
  - `ls -l /etc/nginx/sites-enabled/` 只有 `default -> /etc/nginx/sites-available/default`
  - `curl -sI http://127.0.0.1/` 返回 `HTTP/1.1 200 OK`、`Server: nginx/1.24.0 (Ubuntu)`
  - `ss` 显示 `[::]:80`（我们配置里没写 IPv6 listen）
- **原因**：配置写进了 `sites-available/walunt`，但**没有执行启用步骤**；nginx 只读 `sites-enabled/*`
- **修复**：

  ```bash
  rm -f /etc/nginx/sites-enabled/default
  ln -sf /etc/nginx/sites-available/walunt /etc/nginx/sites-enabled/walunt
  nginx -t && systemctl reload nginx
  ```

- **修复后**：`sites-enabled` 只剩 `walunt` 软链；`curl` 变成 **502**；`Server: nginx`（版本号消失，说明 `server_tokens off` 也生效了）

### 错误 3：看到 `[::]:80` 没意识到含义

- **现象**：`ss` 里同时有 `0.0.0.0:80` 和 `[::]:80`
- **原因**：我们的站点只写了 `listen 80`（IPv4）；`[::]:80` 来自 nginx 默认站点配置
- **修复**：同错误 2，删掉 default 站点后只剩 `0.0.0.0:80`
- **教训**：`ss` 的每一行都要能解释来源；没有解释的行就是线索

### 错误 4：`start` 成功但立刻 `ss` 没 8000、`curl` 得 000

- **现象**：`systemctl status` 显示 active，`Tasks: 1`、`Memory: 2.1M`，`ss` 看不到 8000，`curl` 输出 `000`
- **原因**：`Type=simple` 的 systemd 只保证进程已启动，**不保证服务已经就绪**；uvicorn 正在导入 `main` 与 Chroma，还没执行到绑定端口
- **修复**：等 5 秒再查，端口出现 `127.0.0.1:8000`，`curl` 返回 307，内存 110.2M，Tasks 10
- **教训**：`start` 成功 ≠ 端口就绪；用“等 → `ss` → `curl` → 看日志”确认，不要只看 `systemctl status`

### 错误 5：`curl -I http://walunt.com/` 返回 405

- **现象**：用 `-I` 检查站点返回 `405 Method Not Allowed`，但 `Server: nginx` 正常
- **原因**：`-I` 发的是 **HEAD** 请求；应用的 `/` 路由只支持 GET，FastAPI 没给它加 HEAD
- **修复**：判断站点是否可用时用 GET：
  ```bash
  curl -s -o /dev/null -w "%{http_code}\n" http://walunt.com/
  ```
  只看响应头时也发 GET：
  ```bash
  curl -s -D - -o /dev/null http://walunt.com/ | head -n 10
  ```
- **教训**：405 不等于反代坏了；先看请求方法

### 错误 6：日志里大量 `Invalid HTTP request received` 和扫描路径

- **现象**：`/var/log/walunt.err.log` 里有大量 `WARNING: Invalid HTTP request received.`，访问日志里有 `/wp-config.php`、`/config/aws.yml`、`/api/v1/variables` 等 404
- **原因**：公网上的扫描器在探测常见漏洞；`Invalid HTTP` 是扫描器发了畸形 HTTP 请求
- **修复**：不是故障，无需处理
- **教训**：区分“自己的配置错误”和“公网背景噪声”；判断依据是有没有 Traceback、502、权限错误

### 错误 7（认知错误，已更正）：把旧静态页当成“遗留文件”

- **现象**：日志里 `/static/index.html` 返回 200，一开始被说成“服务器上遗留的旧文件”
- **真相**：韩梁从 B1 起就没部署过服务器，线上跑的就是 B1 之前的旧静态版；所以 200 是**旧版正常表现**
- **修复**：不清理；这不是 B6a 的问题。等部署新版本时再统一处理旧静态文件
- **教训**：在对比本地和线上前，先确认“线上到底跑的是哪次部署”；`git status` 只能说明本地，不能说明线上

## 4. 验收判据与检查

### 4.1 本次已确认（2026-12-15 晚 + 12-16 补测）

- [x] `systemctl status walunt`：`active (running)`，`Loaded ... enabled`，Main PID 171466
- [x] nginx 安装日志创建了 `multi-user.target.wants/nginx.service`（开机自启）
- [x] `ss -ltnp | grep -E ':(80|8000)\b'`：`0.0.0.0:80` = nginx；`127.0.0.1:8000` = python
- [x] `ps -eo user,pid,cmd | grep '[u]vicorn'`：用户 = **walunt**
- [x] `curl http://127.0.0.1:8000/` → **307**（后端本身正常）
- [x] 公网地址：`http://walunt.com/`、`http://www.walunt.com/`、`http://139.224.251.149/` → **307**
- [x] 公网访问 `http://139.224.251.149:8000/` → **000**（超时，外部连不上）
- [x] 响应头：`Server: nginx`，无版本号
- [x] `nginx -t`：`syntax is ok` / `test is successful`
- [x] 浏览器：站点和文章能打开；`/chat` 流式正常（韩梁 20:20 确认；当时页面来自旧版 `walunt.com/static/chat.html`）
- [x] 写库：2026-12-16 韩梁在浏览器发布文章正常（降权后仍能写 `blog.db`）

### 4.2 已写进清单但本次没有单独确认的

- [ ] `systemctl restart walunt` 后站点自动恢复（重启演练）
- [ ] 服务器重启后 nginx 和 walunt 都自启（`systemctl is-enabled walunt nginx` 应都是 enabled）
- [ ] 未登录 `/api/me` 仍 401、`/docs` 仍 404（A0 止血没被反代绕过；部署新版本后重查）
- [ ] `/var/log/walunt.err.log`、`/var/log/nginx/error.log` 无 Traceback / PermissionError / 持续 502

### 4.3 本次没做（后续）

- 限流前移（`limit_req`，对 SSE 长连接要单独设计）和挡扫描器：不是 B6a 核心判据，后续再做
- HTTPS：B6b
- 备份 / 日志轮转：B5

## 5. 常用网络工具与命令速查

### 5.1 DNS / HTTP（在自己电脑上）

| 命令 | 作用 | 本次用途 |
|---|---|---|
| `nslookup walunt.com` | 向 DNS 查询域名对应的 A / AAAA 记录 | 确认 A 记录是否生效：应显示 DNS 服务器和 `Address: 139.224.251.149` |
| `nslookup www.walunt.com` | 检查 `www` 子域单独解析 | 两条 A 记录都验证过 |
| `curl -s -o /dev/null -w "%{http_code}\n" URL` | 只取 HTTP 状态码 | 307=重定向，200=OK，502=网关后面的应用不可用，000=连接没建立（DNS 失败/超时/拒连） |
| `curl -sI URL` | 发 HEAD 请求，只看响应头 | 注意：应用的 `/` 只支持 GET，会得到 405；判断状态码改用上面那条 |
| `curl -s -D - -o /dev/null URL` | 发 GET，打印响应头、丢弃 body | 检查 `Server` 头 |
| `curl --max-time 3 http://IP:8000/` | 带超时的连接测试 | 从公网测 8000 应失败（000/超时） |

> Windows PowerShell 提醒：PowerShell 里 `curl` 是 `Invoke-WebRequest` 的别名，不是真 curl；要用 **`curl.exe`**。

### 5.2 服务器端口与进程

| 命令 | 作用 |
|---|---|
| `ss -ltnp \| grep -E ':(80\|8000)\b'` | 看谁在监听哪些端口、对应哪个进程（`-l` 监听，`-t` TCP，`-n` 数字端口，`-p` 进程） |
| `ps -eo user,pid,cmd \| grep '[u]vicorn'` | 看 uvicorn 进程以谁的身份运行 |
| `id walunt` | 确认用户是否存在及其 uid/gid |
| `ls -ld /path` | 看目录/文件的属主、组、权限 |
| `ls -l /etc/nginx/sites-enabled/` | 看站点软链，确认是否启用了 `walunt`、是否还有 `default` |

### 5.3 systemd / nginx / 日志

| 命令 | 作用 |
|---|---|
| `systemctl daemon-reload` | 改了 `.service` 文件后让 systemd 重新读取 |
| `systemctl start / stop / restart walunt` | 启动/停止/重启应用服务 |
| `systemctl status walunt --no-pager` | 看服务状态、最近日志、启动命令 |
| `systemctl reload nginx` | 重载配置（不中断连接），改站点配置后用 |
| `systemctl is-enabled walunt nginx` | 是否开机自启（应都是 `enabled`） |
| `nginx -t` | 只检查 nginx 配置语法，不改运行状态 |
| `tail -n 30 /var/log/walunt.err.log` | 看应用错误日志 |
| `tail -n 30 /var/log/walunt.log` | 看 uvicorn 访问/启动日志 |
| `tail -n 30 /var/log/nginx/error.log` | 看 nginx 错误（502 时这里会有 connect() failed） |
| `journalctl -u walunt -n 50 --no-pager` | 看 systemd 捕获的服务日志（备用） |

### 5.4 文件、用户、权限

```bash
id walunt || useradd --system --user-group --no-create-home --shell /usr/sbin/nologin walunt
chown -R walunt:walunt /opt/walunt
chmod 600 /opt/walunt/.env
touch /var/log/walunt.log /var/log/walunt.err.log
chown walunt:walunt /var/log/walunt.log /var/log/walunt.err.log
cp /etc/systemd/system/walunt.service /root/walunt.service.before-b6a
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/walunt /etc/nginx/sites-enabled/walunt
nano /etc/systemd/system/walunt.service
```

- `cat 文件` 看小文件
- `nano` 编辑文件：`Ctrl+O` 保存 → 回车 → `Ctrl+X` 退出
- 多行配置不要直接往交互式终端粘 heredoc，容易块没闭合

### 5.5 浏览器侧

- F12 → Network：点开 `/api/chat/stream` 请求，看 **Content-Type: text/event-stream**，回答应逐段出现而不是最后一次性出现
- 普通页面能打开、登录、能看文章，只证明反代通了；**流式必须单独验 SSE**
- 写库要单独验（新建或编辑文章后刷新）

## 6. 回滚

```bash
cp /root/walunt.service.before-b6a /etc/systemd/system/walunt.service
systemctl disable --now nginx
systemctl daemon-reload
systemctl restart walunt
```

含义：停 nginx 释放 80 → 恢复旧的 root 单元（`--host 0.0.0.0 --port 80`）→ walunt 重新接管 80。  
数据库备份在 `/opt/backup/blog-pre-b6a-20261215.db`，除非数据确实坏了，不要回灌（回灌要停服务）。

## 7. 后续待办

1. **重启演练**（§4.2 的未勾选项）；写库已于 2026-12-16 确认。
2. **把本地积累版本部署到服务器**（单独做，不和 B6a 混在一起）：
   - 本地 HEAD `960720d`：B1 测试、B2/B2.5 模板、RAG 索引修复、B3 Alembic
   - 旧静态页（`static/index.html`、旧的 `static/notes/*.html`）不会因为 scp 覆盖自动消失，部署后要在服务器上清理
   - **不能对现有 `blog.db` 直接 `alembic upgrade head`**：先只读检查服务器 7 张表结构和索引，确认后用 `alembic stamp head` 打基线
   - **RAG 索引要在服务器上重建**：旧 `.chroma` 里的 URL 仍指向 `/static/notes/*.html`；12-12 的索引修复改的是索引数据和引用，不是代码
   - `.env`、`blog.db`、`.chroma` 永远只从服务器往本地拿，不要反向上传
3. **B6b：HTTPS**：域名已解析、nginx 已就位，等部署完新版本后再做（证书用 certbot/acme，监听 443，301 跳转）
