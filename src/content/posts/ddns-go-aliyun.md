---
title: ddns-go + 阿里云：让家宽 IPv6 自动变成你的域名
description: 桥接网络里的 ddns-go 看不到 pppoe-wan。用宿主机脚本把 WAN IPv6 写进数据卷、容器读文件更新阿里云 AAAA，附完整脚本、两条必须的防火墙规则和 AAAA 校验。
date: 2026-12-05
tags: [家庭网络, ddns-go, 阿里云, Docker]
draft: false
---

[上一篇](/blog/wireguard-ipv6/) 里 WireGuard 已经通了，但客户端填的是 IPv6 字面地址——每次重新拨号都变，谁记得住。这一篇解决"地址变、域名不变"。

> 域名统一用 `vpn.example.com`，IP 用文档保留段，AccessKey 之类一律不出现。

## 真正的难点不是 DDNS，是"容器看不到 WAN"

ddns-go 本身很简单。难的是：它跑在 Docker 桥接网络里，而**桥接容器看不到宿主机 `pppoe-wan` 上的公网 IPv6**，容器自己也没有原生 IPv6。

常见的两条弯路：

- 在 ddns-go 里选"通过网卡获取 IP"——容器里只有 `eth0`，拿到的是内网地址；
- 让 ddns-go 查外部接口——透明代理会改写出口地址，拿到的不一定是本机 WAN 地址。

我的做法是让宿主机当"眼睛"，容器只负责"用"：

```text
软路由每分钟读 pppoe-wan 的公网 IPv6
    → 写入 ddns-go 数据卷中的 wan_ipv6.txt
    → 容器内 ddns-go 用 cat 读取该文件
    → 调阿里云 HTTPS API
    → 更新 vpn.example.com 的 AAAA 记录
```

容器不需要 host 网络、不需要 Docker socket、也不需要宿主机 SSH 私钥——这三点是我坚持不用 `network_mode: host` 的理由。

## Compose：桥接模式 + 命名卷

```yaml
name: ddns-go

services:
  ddns-go:
    image: m.daocloud.io/docker.io/jeessy/ddns-go:latest
    container_name: ddns-go
    restart: unless-stopped
    environment:
      TZ: Asia/Shanghai
    command:
      - -l
      - 0.0.0.0:9876
    ports:
      - "0.0.0.0:9876:9876"
    volumes:
      - data:/root

volumes:
  data:
    name: ddns-go-data
```

首次部署：

```sh
mkdir -p /opt/docker/ddns_go
# 把上面的 YAML 存成该目录下的 docker-compose.yaml
cd /opt/docker/ddns_go
docker compose config -q
docker compose up -d
docker compose ps
```

`0.0.0.0` 是绑定所有 IPv4 地址，不是"公网可访问"的同义词，也不是 IPv6 的 `[::]`。没有公网 IPv4 不代表能忽略防火墙。

## 为什么容器起来了，局域网还是打不开

这一步很多人栽跟头。`10.10.1.1:9876` 访问时，Docker 会把包 DNAT 到容器地址（本案是 `172.19.0.2:9876`），**从这一刻起它就不是"访问路由器自身"的输入流量，而是转发流量**，走的是 `FORWARD` 链。

而 OpenWrt 自带的 Docker 防火墙区域通常只覆盖 `docker0`，不含 Compose 自定义网桥。于是"端口发布了但打不开"。

补一条精确的转发规则（源 `lan`、目标 `*`、目标 IP 为容器、TCP 9876）：

```ini
config rule 'allow_ddns_go_lan'
    option name 'Allow-DDNS-Go-LAN'
    option src 'lan'
    option dest '*'
    option dest_ip '172.19.0.2'
    option dest_port '9876'
    option proto 'tcp'
    option family 'ipv4'
    option target 'ACCEPT'
```

这是 `/etc/config/firewall` 的配置示例，不是 shell 命令。加完从家里 Wi-Fi 打开 `http://10.10.1.1:9876/`，应看到 DDNS-GO 登录页。

注意"任意目标区域"不等于"全放开"——真正的边界是精确的容器 IP + 端口。

## 还有一条：让容器能连上阿里云

界面能打开、文件也读到了，点更新却报：

```text
dial tcp ...:443: connect: connection refused
```

这是容器出站被 fw4 拦了。给这个容器单独开 HTTPS 出站：

```ini
config rule 'allow_ddns_go_https_out'
    option name 'Allow-DDNS-Go-HTTPS-Out'
    option src '*'
    option src_ip '172.19.0.2'
    option dest 'wan'
    option dest_port '443'
    option proto 'tcp'
    option family 'ipv4'
    option target 'ACCEPT'
```

这是"容器主动出站"，不是"公网能访问 443"。别图省事把 Docker 到所有区域的流量全放开。

## 阿里云侧：一个只干 DNS 的 RAM 用户

- 在 RAM 访问控制里建一个**专门用于 DDNS** 的用户，给它建 AccessKey，密钥只填进 ddns-go 页面，不写进笔记、不进聊天。
- 权限要云解析记录的读写。系统策略 `AliyunDNSFullAccess` 能满足需求，但它覆盖整个云解析；能维护自定义策略时，应该收窄到必要 API 和这一个域名。
- 别把"域名注册管理"和"云解析记录管理"混成一件事。
- 还有个前提：域名的权威 DNS 必须**真的**托管在阿里云解析上。在阿里云买域名，不等于记录也在阿里云。

## 宿主机脚本：把 WAN 地址写进数据卷

文件：`/opt/docker/ddns_go/update-wan-ipv6.sh`

```sh
#!/bin/sh
set -eu
PATH=/usr/sbin:/usr/bin:/sbin:/bin
export PATH

data_dir=$(docker volume inspect ddns-go-data --format '{{.Mountpoint}}')
case "$data_dir" in
    /opt/docker/volumes/ddns-go-data/_data) ;;
    *) logger -t ddns-go-ipv6 'Unexpected volume path; update skipped'; exit 1 ;;
esac
[ -d "$data_dir" ] || exit 1

wan_ipv6=$(ip -6 -o addr show dev pppoe-wan scope global 2>/dev/null |
    awk '!/deprecated|tentative|dadfailed/ {split($4, addr, "/"); if (addr[1] ~ /^[23]/) {print addr[1]; exit}}')

if [ -z "$wan_ipv6" ]; then
    rm -f "$data_dir/wan_ipv6.txt"
    exit 0
fi

if [ -f "$data_dir/wan_ipv6.txt" ] && [ "$(cat "$data_dir/wan_ipv6.txt")" = "$wan_ipv6" ]; then
    exit 0
fi

tmp_file=$(mktemp "$data_dir/.wan-ipv6.XXXXXX")
trap 'rm -f "$tmp_file"' EXIT
printf '%s\n' "$wan_ipv6" > "$tmp_file"
chmod 644 "$tmp_file"
mv "$tmp_file" "$data_dir/wan_ipv6.txt"
trap - EXIT
```

几个刻意的设计：

- 过滤 `deprecated` / `tentative` / `dadfailed` 的地址，只取 `2` 或 `3` 开头的全球单播；
- 没有可用地址时**删掉**旧文件，避免把过期地址喂给 ddns-go；
- 写临时文件再 `mv`，原子替换，容器不会读到半行内容；
- **数据卷路径显式校验**，路径不符直接退出并写日志。这条是为了防止"照抄到另一台机器"——换了 Docker 数据根目录或卷名，脚本应当失败，而不是悄悄写到一个没人读的地方。

保存后：

```sh
chmod 700 /opt/docker/ddns_go/update-wan-ipv6.sh
sh -n /opt/docker/ddns_go/update-wan-ipv6.sh
/opt/docker/ddns_go/update-wan-ipv6.sh
docker exec ddns-go cat /root/wan_ipv6.txt
```

输出应该是一个干净的 IPv6 地址，不带 `/64`、不带 URL 和端口。

## 每分钟刷新一次

LuCI **系统 → 计划任务**，追加一行（别覆盖已有任务）：

```text
* * * * * /opt/docker/ddns_go/update-wan-ipv6.sh >/dev/null 2>&1
```

检查：

```sh
crontab -l | grep update-wan-ipv6
/etc/init.d/cron status
```

这只负责"文件是新的"，DNS 什么时候真正更新仍由 ddns-go 的检查周期决定——别指望地址一变全球 DNS 立刻生效。

## ddns-go 里怎么填

| 项目 | 设置 |
| --- | --- |
| DNS 服务商 | 阿里云 |
| AccessKey ID / Secret | 专用 RAM 用户的凭据 |
| IPv4 更新 | 关闭 |
| IPv6 更新 | 开启 |
| IPv6 获取 IP 方式 | 通过命令获取 |
| 命令 | `cat /root/wan_ipv6.txt` |
| Domains | `vpn.example.com` |
| TTL | 服务商支持时可选 300 秒，否则用默认 |

Domains 填完整域名，不要带 `http://`、方括号或端口。保存后看日志，成功时是这种形式：

```text
新增域名解析 vpn.example.com 成功!
IP: 2001:db8:8f::1234
```

不需要先手动加一条固定 AAAA 再让 DDNS "接管"；但**如果已经存在多条同名 AAAA，先清掉**，否则客户端可能轮询到旧地址。

## 验证：查 AAAA，然后把手机切到域名

```sh
nslookup -type=AAAA vpn.example.com 223.5.5.5
```

`nslookup` 不支持这个参数时，用阿里云的 DoH 接口：

```sh
curl -sS --connect-timeout 5 --max-time 10 \
  'https://dns.alidns.com/resolve?name=vpn.example.com&type=AAAA'
```

Windows 上：

```powershell
Resolve-DnsName vpn.example.com -Type AAAA -Server 223.5.5.5
```

成功的 JSON 应该是 `Status: 0`，`Answer` 里有 `type: 28`，地址和 `pppoe-wan` 上的一致。

**别用不带类型参数的 `nslookup` 判死刑**：A 和 AAAA 是两次不同的查询，缓存也各算各的。本次就出现过"AAA 没写进去"的误判，其实只是查了 A。

确认后把手机节点的"对端"从字面地址改成 `vpn.example.com:51820`——域名不加方括号，只有 IPv6 字面地址才加——关掉隧道再开，回到 [验证握手](/blog/wireguard-ipv6/#用固定地址先验证握手) 那一步。

地址变化后，链路是"文件刷新 → ddns-go 更新 → DNS TTL 缓存 → 客户端重新解析"四段延迟叠起来。客户端还连着旧地址时，先关了重开，别指望已有会话自动漂移。

## 本期遗留

- **不要用 `docker restart ddns-go` 改端口映射**：它只重启已有容器。要应用新 Compose 用 `docker compose up -d`，然后复查容器 IP 是否还是 `172.19.0.2`——防火墙规则绑的是这个地址。
- VPN 内访问 ddns-go 管理页需要**另一条**规则（源 `wg`、目标容器 IP、TCP 9876）。本案只在家里 LAN 侧初始化，没建这条。
- 容器 IP 是动态的。重建网络、恢复备份或调整 Docker IPAM 之后都要重新核对；正经做法是给它规划固定地址和专用防火墙区域。

排障细节看下一篇：[WireGuard / ddns-go 排障清单](/blog/home-net-troubleshooting/)。
