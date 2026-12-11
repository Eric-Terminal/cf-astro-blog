export interface SiteConfig {
	name: string;
	url: string;
	description: string;
	author: string;
	language: string;
	comments: CommentConfig;
}

export interface CommentConfig {
	provider: "giscus";
	repo: string;
	repoId: string;
	category: string;
	categoryId: string;
	// 匿名文章需要通过 specific + 自定义 term 映射，避免暴露真实路径或标题
	mapping: "pathname" | "url" | "title" | "og:title" | "specific";
	strict: boolean;
	reactionsEnabled: boolean;
	inputPosition: "top" | "bottom";
	lang: string;
}

export const siteConfig: SiteConfig = {
	name: "Eric-Terminal 的博客",
	url: "https://blog.ericterminal.com",
	description: "记录 Cloudflare、前端工程、系统设计与长期有效的技术经验。",
	author: "Eric",
	language: "zh-CN",
	comments: {
		provider: "giscus",
		repo: "Eric-Terminal/cf-astro-blog",
		repoId: "R_kgDORhlfAw",
		category: "Announcements",
		categoryId: "DIC_kwDORhlfA84C39BM",
		mapping: "pathname",
		strict: false,
		reactionsEnabled: true,
		inputPosition: "top",
		lang: "zh-CN",
	},
};

export interface PaginationParams {
	page: number;
	limit: number;
}

export interface PaginatedResponse<T> {
	data: T[];
	total: number;
	page: number;
	limit: number;
	totalPages: number;
}

export type PostStatus = "draft" | "published" | "scheduled";
