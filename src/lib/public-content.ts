import { and, eq, isNotNull, like, lte, or } from "drizzle-orm";
import { blogPosts } from "@/db/schema";
import { encodeRouteParam } from "@/lib/security";

export const PUBLIC_POST_STATUS = "published";
export const SCHEDULED_POST_STATUS = "scheduled";
export const UNLISTED_ROBOTS_DIRECTIVE =
	"noindex, nofollow, noarchive, nosnippet";

const SHORT_KEY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

/**
 * 文章已到达可阅读状态的底层条件（已发布，或定时发布且时间已到），不区分是否开启匿名模式。
 */
export function getPublishedPostStatusCondition() {
	const nowIso = new Date().toISOString();
	return or(
		eq(blogPosts.status, PUBLIC_POST_STATUS),
		and(
			eq(blogPosts.status, SCHEDULED_POST_STATUS),
			isNotNull(blogPosts.publishAt),
			lte(blogPosts.publishAt, nowIso),
		),
	);
}

/**
 * 公开列表与订阅源可见条件：必须未开启匿名模式，用于首页、归档、RSS、Sitemap 等公开聚合入口。
 */
export function getPublicPostVisibilityCondition() {
	return and(
		eq(blogPosts.isUnlisted, false),
		getPublishedPostStatusCondition(),
	);
}

/**
 * 普通公开文章按 slug 直达条件（/blog/[slug] 与 /blog/[slug].md 专用，拒绝匿名文章从旧路径被访问）。
 */
export function getPublicPostBySlugCondition(slug: string) {
	return and(eq(blogPosts.slug, slug), getPublicPostVisibilityCondition());
}

/**
 * 匿名模式文章按 slug 直达条件（/blog/u/[slug] 与 /blog/u/[slug].md 专用）。
 */
export function getUnlistedPostBySlugCondition(slug: string) {
	return and(
		eq(blogPosts.slug, slug),
		eq(blogPosts.isUnlisted, true),
		getPublishedPostStatusCondition(),
	);
}

export function getPublicPostKeywordCondition(pattern: string) {
	return or(
		like(blogPosts.title, pattern),
		like(blogPosts.content, pattern),
		like(blogPosts.excerpt, pattern),
	);
}

export function getPublicPostSearchCondition(pattern: string) {
	return and(
		getPublicPostVisibilityCondition(),
		getPublicPostKeywordCondition(pattern),
	);
}

/**
 * 根据文章是否开启匿名模式生成对外访问路径。
 */
export function buildPostPublicPath(slug: string, isUnlisted = false): string {
	const encoded = encodeRouteParam(slug);
	return isUnlisted ? `/blog/u/${encoded}` : `/blog/${encoded}`;
}

/**
 * 生成去易混淆字符的小写字母数字随机短码，用于默认匿名路径后缀或独立评论标识。
 */
export function generateRandomPostShortKey(length = 8): string {
	const safeLength = Math.max(4, Math.min(32, Math.trunc(length)));
	const bytes = new Uint8Array(safeLength);
	crypto.getRandomValues(bytes);
	let result = "";
	for (const byte of bytes) {
		result += SHORT_KEY_ALPHABET[byte % SHORT_KEY_ALPHABET.length];
	}
	return result;
}

/**
 * 生成写入 GitHub Discussions 标题的脱敏评论标识，避免暴露文章真实标题与路径。
 */
export function formatUnlistedGiscusTerm(commentKey: string): string {
	return `Hidden #${commentKey.trim()}`;
}
