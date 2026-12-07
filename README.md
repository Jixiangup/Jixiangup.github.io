# Jixiang

使用 Astro 和 Tailwind CSS 构建的个人主页，博客是其中一个板块。用 Bun 管理依赖。

## 改主页内容

个人简介、社交链接和项目都在 `src/data/site.ts`，直接改即可。项目页 `/projects/` 按 `category` 分组列出全部项目，`featured: true` 的项目会同时出现在首页。

## 本地预览

需要 Bun 1.4 或更新版本（Astro 本身仍需 Node.js 24+）。

```sh
bun install
bun run dev
```

`bun run check` 检查类型，`bun run build` 生成静态站点，`bun run preview` 预览构建结果。

## 写文章

在 `src/content/posts/` 新建 Markdown 文件。用简短英文文件名作为文章网址。文章地址为 `/blog/文件名/`。

```markdown
---
title: 文章标题
description: 用一句话介绍这篇文章。
date: 2026-12-07
tags: [写作, Markdown]
draft: false
---

从这里开始写正文。
```

填入新的标签后，构建时会自动生成对应的标签页（`/blog/tags/标签/`），并出现在博客页左侧的筛选栏里。`draft: true` 的文章不会进入站点构建产物。

## 标签就是知识库分类

标签不是随手打的，它是这个站点的知识库索引：

- **系列标签放第一位**，比如 `家庭网络`。点开 `/blog/tags/家庭网络/` 就是那个主题下所有文章的目录页。
- 后面跟 2–3 个技术标签，如 `WireGuard`、`Traefik`、`Jellyfin`；区分"怎么装"和"装坏了怎么救"时加一个类型标签如 `排障`。
- 大小写固定，别造近义词（`Wireguard` / `WG` 并存会让索引失效）。

仓库是公开的，写自建服务内容时，域名用 `example.com`、公网 IPv6 用文档保留段 `2001:db8::/32`，密码、私钥、Token、Cookie 一律不写。完整约定见 [AGENTS.md](AGENTS.md)。

## 部署

在 GitHub 仓库的 **Settings → Pages** 中将 **Source** 选为 **GitHub Actions**。推送到 `main` 后，部署工作流会构建并发布站点。
