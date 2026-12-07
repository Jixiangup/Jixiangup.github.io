---
title: 家庭 NAS 装机清单：i3-12100 + 12TB CMR，先一块盘起步
description: 一台同时当软路由和媒体库的 x86 主机：硬件怎么挑、盘位怎么留、核显转码与 4K 并发该怎么验收。
date: 2026-12-02
tags: [家庭网络, NAS, 硬件]
draft: false
---

家里那台"什么都要干"的机器，最后都会长成同一个样子：一台 x86 小主机，既做软路由拨号，又做 Docker 宿主，还顺手当媒体库。这篇记录我这台的选型思路和验收方法。

定位先说清楚：**首期一块 128 GB NVMe 装系统 + 一块 12 TB SATA 放数据**，机箱预留八个 3.5 英寸盘位，以后缺空间就逐块加盘。不追求一步到位，追求"加盘不用换机箱"。

## 硬件清单

| 配件 | 型号和数量 | 用途与装机要点 |
| --- | --- | --- |
| CPU 和散热 | Intel Core i3-12100 盒装 × 1 | 带 UHD 730 核显，支持 Quick Sync。用盒装附送的 Laminar RM1 散热器即可。 [Intel CPU 规格](https://www.intel.com/content/www/us/en/products/sku/134584/intel-core-i312100-processor-12m-cache-up-to-4-30-ghz/specifications.html) · [RM1 规格](https://www.intel.com/content/www/us/en/support/articles/000089190/processors/intel-core-processors.html) |
| 主板 | 微星 PRO B760M-A DDR4 II × 1 | Micro-ATX，板载四个 SATA、两个 M.2 和一个 Realtek 2.5GbE 网口。`PCI_E3` 长槽留给 SATA 扩展卡，该槽电气规格为 PCIe 4.0 ×4。 [微星规格](https://www.msi.cn/Motherboard/PRO-B760M-A-DDR4-II/Specification) |
| 内存 | 金士顿 ValueRAM DDR4-3200 16 GB × 1，`KVR32N22S8/16` | 288 针台式机 UDIMM，单条装在 `DIMMA2`。16 GB 给 Docker 服务留余量。 [金士顿规格](https://www.kingston.com/en/memory/search?partId=KVR32N22S8%2F16) |
| 系统盘 | 128 GB M.2 2280 NVMe × 1，可选 WD PC SN520 `SDAPNUW-128G` | 装在 `M2_1`，只放系统和应用配置；媒体文件全部放数据盘。 [SN520 规格](https://documents.sandisk.com/content/dam/asset-library/en_us/assets/public/western-digital/product/internal-drives/pc-sn520-ssd/data-sheet-pc-sn520-compute.pdf) |
| 数据盘 | WD Red Plus 12 TB × 1，`WD120EFBX` | 3.5 英寸 SATA、CMR。首期只有一块数据盘，重要文件必须独立备份——单盘没有冗余。 [WD Red Plus 规格](https://documents.westerndigital.com/content/dam/doc-library/en_us/assets/public/western-digital/product/internal-drives/wd-red-plus-hdd/data-sheet-western-digital-wd-red-plus-hdd.pdf) |
| 机箱 | Fractal Design Node 804 × 1 | 八个专用 3.5 英寸盘位。买二手时确认 6 TB 以上硬盘所需的托架转接件齐全。 [机箱规格](https://www.fractal-design.com/products/cases/node-series/node-804/) · [大容量硬盘安装说明](https://support.fractal-design.com/support/solutions/articles/4000194652-node-804-installing-large-capacity-drives-6tb-) |
| 电源 | 海韵 FOCUS GX-550 金牌全模组 × 1 | 选原装配齐 10 个 SATA 供电头的版本，二手到手核对随附线材。 [海韵规格](https://seasonic.com/wp-content/uploads/2024/04/FOCUS-GX-FX.pdf) |
| SATA 数据线 | 首期 1 根 | 每加一块 SATA 硬盘就补一根数据线，硬盘另接电源的 SATA 供电头。 |
| SATA 扩展卡 | 第五块硬盘时再加 ASM1166 六口卡 × 1，可选 StarTech `6P6G-PCIE-SATA-CARD` | 前四盘接主板，第五至第八盘接扩展卡。 [StarTech 规格](https://www.startech.com/en-us/cards-adapters/6p6g-pcie-sata-card) |

几个当时想过的取舍：

- **为什么用 i3-12100 而不是 N100**：需要 Quick Sync 转码，同时软路由要跑 PPPoE 和多 Docker 服务，四核八线程比 N100 的四小核更从容；代价是待机功耗高一些。
- **为什么坚持 CMR 盘**：媒体库是典型的持续写入 + 随机读，SMR 盘在大文件写入时掉速明显，二手市场鱼龙混杂，认型号比认容量重要。
- **为什么 16 GB 单条**：先单条省事，`DIMMA2` 旁边还留着插槽，将来加内存不用重买。

## 系统和服务怎么摆

- **ImmortalWrt** 选 Generic x86/64 目标，按实际启动方式选镜像。如果兼作主路由且 WAN 和 LAN 各要一根网线，注意这板子只有一个 2.5GbE 口——单口方案需要支持 VLAN 的交换机来分 WAN 和 LAN，这是选型时最容易漏掉的一笔预算。 [ImmortalWrt 固件选择器](https://firmware-selector.immortalwrt.org/)
- **Docker 和 Jellyfin**：把数据盘上的 `/opt/media/jellyfin` 挂进容器里的 `/media`。Jellyfin 负责局域网电视、手机和电脑的播放，外网通过 WireGuard 回来看，不需要给播放器开公网端口。
- **媒体自动化**：搜索、转存、下载、整理入库这一整套跑在 Docker 里，和 Jellyfin 共用同一个媒体目录。这部分和硬件解耦，换机器不用重来。

装机后的第一件事不是装服务，而是**把挂载点和分区布局记下来**：系统盘挂了什么、数据盘是什么文件系统、Docker 数据根在哪。三个月后回头看，这些比任何配置文档都难回忆。

## 4K 播放验收

电视能直接播放原文件时，客户端负责解码，实际并发主要取决于片源码率和各端网络。拿 60 Mb/s 的片源估算，四路直放合计约 240 Mb/s，还得给码率波动留余量——千兆内网够用，Wi-Fi 就未必。

需要转码时，把宿主机核显的渲染设备传进容器并启用 Quick Sync：

```yaml
services:
  jellyfin:
    devices:
      - /dev/dri:/dev/dri
```

然后拿常看的 HEVC/HDR 片源配字幕，一路一路往上加，在 Jellyfin 控制台核对直放、转码和掉帧情况。"支持硬解"和"能扛住几路"是两件事，最终并发数以实测为准。 [Jellyfin Intel 硬件加速文档](https://jellyfin.org/docs/general/administration/hardware-acceleration/intel/)

## 小结

这套配置的核心不是性能，而是**留好扩展位**：八个盘位、一个 PCIe ×4 长槽、一个空闲内存槽。真正让家庭服务器难受的从来不是 CPU 不够快，而是"想加盘发现机箱塞不下"。

网络侧怎么把它变成能从外面安全访问的服务，是另外两篇的事：[WireGuard + IPv6 组网](/blog/wireguard-ipv6/) 和 [Traefik 内网 HTTPS 网关](/blog/traefik-internal-https/)。
