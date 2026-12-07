---
title: 一台 Traefik 管住内网 HTTPS：通配证书 + 容器零配置接入
description: Traefik 跑在软路由上做内网网关：阿里云 DNS-01 签通配证书，LAN 与 WireGuard 双白名单，新容器只加两条标签就拿到 HTTPS 域名，全程不对外开放 80/443。
date: 2026-12-07
tags: [家庭网络, Traefik, HTTPS, Docker]
draft: false
---

家里的 Web 应用一多，"记住哪个端口是哪个服务"就成了负担。更麻烦的是，浏览器对非 HTTPS 页面的态度越来越差，而给每个内网服务单独申请证书简直是自虐。

解法是**一个泛域名 + 一张通配证书 + 一个反向代理**：容器起来就自动有 `https://名字.apps.example.com`，容器停了路由自动消失。

> 文中域名统一用 `example.com`，内网段为示例值。

## 先看结果

| 域名 | 指向 | 谁能访问 |
| --- | --- | --- |
| `tv.example.com` | Jellyfin | LAN + WireGuard |
| `luci.example.com` | LuCI（软路由后台） | LAN + 指定手机 `10.66.66.2/32` |
| `ddns.example.com` | ddns-go | LAN + 指定手机 |
| `任何名字.apps.example.com` | 任意新容器 | LAN + WireGuard |

全部走 HTTPS，全部解析到内网 IP（`10.10.1.1`），公网侧**没有**开放 80/443。

## 三个设计决定，先说服自己

**1. 用通配证书，不逐域名签。** 证书是 `*.apps.example.com` 加几个 SAN，走阿里云 DNS-01 校验。DNS-01 的好处是不需要公网能访问 80/443——毕竟这整套都在内网。新增应用不用等证书，也不会因为某个域名没加进证书而告警。

**2. Traefik 用 host 网络，直接绑 LAN 地址。** `10.10.1.1:80` 和 `:443`，80 一律跳 443。用 host 网络是为了拿到客户端真实源 IP——如果用 bridge + 端口映射，Traefik 看到的全是 Docker 网关地址，基于 IP 的白名单就废了。

**3. 不给 Traefik 挂 `/var/run/docker.sock`。** 挂了就等于把宿主机 root 权限交给一个容器。这里用一个小巧的 HAProxy 只读代理，**只放行容器发现需要的几个 API 路径**：

```text
Traefik ──unix socket──> HAProxy（只读，白名单 5 个路径）──> dockerd
```

## Compose

```yaml
services:
  traefik:
    image: traefik:v3.8.0
    network_mode: host
    restart: unless-stopped
    depends_on:
      - docker-discovery
    environment:
      ALICLOUD_ACCESS_KEY_FILE: /run/secrets/alidns_access_key
      ALICLOUD_SECRET_KEY_FILE: /run/secrets/alidns_secret_key
    secrets:
      - alidns_access_key
      - alidns_secret_key
    volumes:
      - ./traefik.yaml:/etc/traefik/traefik.yaml:ro
      - ./dynamic:/etc/traefik/dynamic:ro
      - /opt/docker/traefik/state:/var/lib/traefik
      - docker-discovery:/run/docker-discovery:ro

  docker-discovery:
    image: haproxy:3.2-alpine
    user: "0:0"
    network_mode: none
    restart: unless-stopped
    read_only: true
    cap_drop:
      - ALL
    security_opt:
      - no-new-privileges:true
    volumes:
      - ./haproxy.cfg:/usr/local/etc/haproxy/haproxy.cfg:ro
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - docker-discovery:/run/docker-discovery

secrets:
  alidns_access_key:
    file: /opt/docker/traefik/secrets/alidns_access_key
  alidns_secret_key:
    file: /opt/docker/traefik/secrets/alidns_secret_key

volumes:
  docker-discovery:
```

密钥用 file secret 挂进去，通过 `ALICLOUD_*_FILE` 读取，环境变量里不出现明文。发现代理本身：`network_mode: none`、`read_only`、drop 全部 capability——它能做的只有读几个 GET。

`haproxy.cfg` 的白名单长这样：

```text
frontend docker_discovery
    bind /run/docker-discovery/docker.sock mode 600

    acl discovery_method method GET HEAD
    acl discovery_path path_reg ^(/v[0-9]+[.][0-9]+)?/(_ping|version|events|containers/json|containers/[0-9a-f]{64}/json)$
    http-request deny unless discovery_method discovery_path

    default_backend docker_engine
```

`events` 是必须的（Traefik 靠它感知容器上下线），`containers/json` 和单个容器详情够它拼出路由，其余一律 403。

## 静态配置

```yaml
entryPoints:
  web:
    address: 10.10.1.1:80
    http:
      redirections:
        entryPoint:
          to: websecure
          scheme: https
          permanent: false
  websecure:
    address: 10.10.1.1:443
    asDefault: true
    http:
      middlewares:
        - lan-and-wireguard@file
      tls:
        certResolver: alidns
        domains:
          - main: "*.apps.example.com"
            sans:
              - tv.example.com
              - luci.example.com
              - ddns.example.com

providers:
  docker:
    endpoint: unix:///run/docker-discovery/docker.sock
    exposedByDefault: false
    watch: true
    defaultRule: 'Host(`{{ normalize (default .Name (index .Labels "lan.hostname")) }}.apps.example.com`)'
  file:
    directory: /etc/traefik/dynamic
    watch: true

certificatesResolvers:
  alidns:
    acme:
      storage: /var/lib/traefik/acme.json
      dnsChallenge:
        provider: alidns
```

三个要点：

- `exposedByDefault: false`：容器默认**不**暴露，必须显式写 `traefik.enable: "true"`。
- `defaultRule`：用容器名（或标签 `lan.hostname`）自动拼子域名，所以新应用不用写 router 规则。
- `websecure` 上挂了默认中间件 `lan-and-wireguard@file`，**所有**域名默认只允许内网来源。

## 动态配置：白名单在这

```yaml
http:
  routers:
    luci:
      rule: Host(`luci.example.com`)
      entryPoints: [websecure]
      service: luci
      middlewares: [luci-clients]

  middlewares:
    lan-and-wireguard:
      ipAllowList:
        sourceRange:
          - 10.10.1.0/24
          - 10.66.66.0/24
          - 10.66.67.0/24
    luci-clients:
      ipAllowList:
        sourceRange:
          - 10.10.1.0/24
          - 10.66.66.2/32
    ddns-clients:
      ipAllowList:
        sourceRange:
          - 10.10.1.0/24
          - 10.66.66.2/32

  services:
    luci:
      loadBalancer:
        servers:
          - url: http://127.0.0.1:8081
```

管理类应用（LuCI、ddns-go）不用默认中间件，而是单独收窄到"LAN + 这台手机"。这是"内网也不是人人可信"的基本态度——同一个 Wi-Fi 上还有电视、扫地机器人、访客手机。

LuCI 由 OpenWrt 的 `uhttpd` 提供，所以走文件 provider 反代到 `127.0.0.1:8081`，不经过 Docker。

## 新应用怎么接入

在应用的 Compose 服务上加两条标签，`docker compose up -d`，完事：

```yaml
labels:
  traefik.enable: "true"
  lan.hostname: notes
  traefik.http.services.notes.loadbalancer.server.port: "8080"
```

- 子域名默认取 Docker 服务名，`lan.hostname` 可以改名；
- 端口填**容器内**的 HTTP 监听端口；
- 应用只要监听容器网卡就行，**不用写 `ports`**，Traefik 直接连 Compose 网桥上的地址；
- 需要管理白名单时加 `traefik.http.routers.notes.middlewares: luci-clients@file`。

同一台主机上的 Jellyfin、ddns-go 就是这样接进来的，`ddns-go` 的标签单独留了一份配置作为参考：

```yaml
services:
  ddns-go:
    labels:
      traefik.enable: "true"
      traefik.http.routers.ddns-go.rule: "Host(`ddns.example.com`)"
      traefik.http.routers.ddns-go.middlewares: ddns-clients@file
      traefik.http.services.ddns-go.loadbalancer.server.port: "9876"
```

## 几个容易误解的点

**通配 DNS 不等于"下线就 404"以外的行为。** `*.apps.example.com` 永远解析到 `10.10.1.1`，容器停了以后 Traefik 找不到路由，返回 404。所以"域名解析成功"不代表服务活着，两者要分开验证。

**反代后应用看到的源 IP 会变。** Jellyfin 需要把 Docker 网桥网关（本案 `172.20.0.1`）加进 Known Proxies，否则它会把所有请求都当成来自同一个陌生地址。

**DNS-01 和"公网开放端口"没有关系。** Let's Encrypt 通过验证的是你写的 DNS TXT 记录，不需要能从公网访问 80/443，也不需要把内网服务暴露出去。凭据和 `acme.json` 都在软路由上，记得一起备份。

**先验证再上线。** 上线的顺序是：LAN 内验证三个域名的 DNS、证书链、页面和 80→443 跳转；再起一个带标签的临时容器验证"起来就 200、删掉就 404"；最后才谈外网。

## 恢复顺序

改动前的配置都在路由器 `/opt/docker/traefik/backup/`。真要回退，**保留一个 LAN SSH 会话**，然后：

1. 停 Traefik；
2. 恢复 `uhttpd`、防火墙和 DHCP 配置并重载服务（否则后台可能先失联）；
3. 按各自原项目恢复 Docker 应用，Jellyfin 的反代设置在 `jellyfin-network.xml`；
4. 最后再起 Traefik。

顺序反了，很可能连回后台的路都没了。

## 参考

- [Traefik Docker 发现](https://doc.traefik.io/traefik/reference/install-configuration/providers/docker/)
- [Traefik ACME](https://doc.traefik.io/traefik/https/acme/)
- [AliDNS 凭据变量（lego）](https://go-acme.github.io/lego/dns/alidns/)
- [Jellyfin 反向代理](https://jellyfin.org/docs/general/post-install/networking/reverse-proxy/)
- 前置两篇：[WireGuard + IPv6](/blog/wireguard-ipv6/) · [ddns-go + 阿里云](/blog/ddns-go-aliyun/)
