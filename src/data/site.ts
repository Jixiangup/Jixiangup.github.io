// 个人信息、社交链接和项目列表。直接改这里即可更新主页和项目页。

export const profile = {
  name: '吉祥',
  handle: 'Jixiang',
  location: '中国 · 深圳',
  role: 'MES 智能制造 · 研发总监',
  intro: '先后做过 Web3 去中心化社交、大数据中台，还有报关、物流 ERP，现在在一家 MES 智能制造公司当研发总监。写代码最喜欢 Rust，Go、Java、TypeScript 也都写，前端 Vue、React 都碰过。平时爱捣鼓桌面工具和小而专注的库，遇到折腾人的问题会顺手写成文章。',
};

export type SocialLink = {
  label: string;
  href: string;
  /** 内联 SVG，颜色跟随当前文字色（currentColor） */
  icon?: string;
};

export const links: SocialLink[] = [
  {
    label: 'GitHub',
    href: 'https://github.com/Jixiangup',
    icon: '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>',
  },
];

export type Project = {
  name: string;
  description: string;
  tags: string[];
  href: string;
  category: '应用' | '库' | '工具';
  /** 是否在首页展示 */
  featured?: boolean;
};

export const projectCategories = ['应用', '库', '工具'] as const;

export const projects: Project[] = [
  {
    name: 'ryze',
    description: '基于 Rust + GPUI 的英雄联盟桌面助手，通过本地 LCU 提供选人、符文和对局信息。',
    tags: ['Rust', 'GPUI'],
    href: 'https://github.com/Jixiangup/ryze',
    category: '应用',
    featured: true,
  },
  {
    name: 'jingzhe',
    description: '声明式、异步、类型安全的 Rust Telegram Bot API 库。',
    tags: ['Rust', 'Async'],
    href: 'https://github.com/Jixiangup/jingzhe',
    category: '库',
    featured: true,
  },
  {
    name: 'jixue',
    description: '日常工作用的工具盒子。',
    tags: ['Rust'],
    href: 'https://github.com/Jixiangup/jixue',
    category: '工具',
    featured: true,
  },
  {
    name: 'guyu',
    description: '全自动点播引擎。给一个剧名，搜索、校验、转存、下载到 Jellyfin 入库一路走完，业务逻辑全在 WASM 插件里。',
    tags: ['Rust', 'WASM'],
    href: 'https://github.com/Jixiangup/guyu',
    category: '应用',
    featured: true,
  },
  {
    name: 'rust-extension',
    description: 'Rust 扩展系统的设计示例。',
    tags: ['Rust'],
    href: 'https://github.com/Jixiangup/rust-extension',
    category: '库',
  },
  {
    name: 'filerename',
    description: '批量重命名文件的小工具。',
    tags: ['Rust', 'CLI'],
    href: 'https://github.com/Jixiangup/filerename',
    category: '工具',
  },
  {
    name: 'hltv',
    description: 'HLTV 数据爬虫 API。',
    tags: ['爬虫', 'API'],
    href: 'https://github.com/Jixiangup/hltv',
    category: '工具',
  },
];
