import { Buffer } from 'node:buffer';
import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'posts'>;

export async function getPosts() {
  const posts = await getCollection('posts', ({ data }) => !data.draft);
  return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id));
}

export function postUrl(id: string) {
  return '/blog/' + id.split('/').map(encodeURIComponent).join('/') + '/';
}

export function dateLabel(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function dateDisplay(date: Date) {
  return dateLabel(date).replaceAll('-', '.');
}

export function tagId(tag: string) {
  // Keep plain words readable and give tags with URL punctuation their own namespace.
  if (/^[\p{L}\p{N}-]+$/u.test(tag)) return tag;
  return '_' + Buffer.from(tag).toString('base64url');
}

export function tagUrl(tag: string) {
  return '/blog/tags/' + encodeURIComponent(tagId(tag)) + '/';
}

export function groupByTag(posts: Post[]) {
  const groups = new Map<string, Post[]>();

  for (const post of posts) {
    for (const tag of post.data.tags) {
      const group = groups.get(tag) ?? [];
      group.push(post);
      groups.set(tag, group);
    }
  }

  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'zh-CN'));
}
