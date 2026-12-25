import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import { sql } from "drizzle-orm";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import { blogPosts } from "../../src/db/schema";
import {
	buildPostPublicPath,
	formatUnlistedGiscusTerm,
	generateRandomPostShortKey,
	getPublicPostBySlugCondition,
	getPublicPostKeywordCondition,
	getPublicPostSearchCondition,
	getUnlistedPostBySlugCondition,
	UNLISTED_ROBOTS_DIRECTIVE,
} from "../../src/lib/public-content";
import { buildProtectedAssetHeaders } from "../../src/lib/security";

const dialect = new SQLiteSyncDialect();

describe("公开内容保护", () => {
	test("文章详情过滤条件会限制为已发布或已到时的定时文章，并排除匿名文章", () => {
		const compiled = dialect.sqlToQuery(
			sql`select * from ${blogPosts} where ${getPublicPostBySlugCondition("draft-post")}`,
		);

		assert.match(compiled.sql, /"blog_posts"\."slug" = \?/u);
		assert.match(compiled.sql, /"blog_posts"\."is_unlisted" = \?/u);
		assert.match(compiled.sql, /"blog_posts"\."status" = \?/u);
		assert.ok(compiled.params.includes("draft-post"));
		assert.ok(
			compiled.params.some((value) => value === 0 || value === false),
			"公开详情过滤条件应排除匿名文章",
		);
		assert.ok(compiled.params.includes("published"));
		assert.ok(compiled.params.includes("scheduled"));
	});

	test("匿名文章过滤条件会匹配 is_unlisted 并限制为已到达发布状态", () => {
		const compiled = dialect.sqlToQuery(
			sql`select * from ${blogPosts} where ${getUnlistedPostBySlugCondition("secret-note")}`,
		);

		assert.match(compiled.sql, /"blog_posts"\."slug" = \?/u);
		assert.match(compiled.sql, /"blog_posts"\."is_unlisted" = \?/u);
		assert.match(compiled.sql, /"blog_posts"\."status" = \?/u);
		assert.ok(compiled.params.includes("secret-note"));
		assert.ok(
			compiled.params.some((value) => value === 1 || value === true),
			"匿名详情过滤条件应匹配匿名文章",
		);
		assert.ok(compiled.params.includes("published"));
		assert.ok(compiled.params.includes("scheduled"));
	});

	test("搜索过滤条件会限制为已发布或已到时的定时文章，并排除匿名文章", () => {
		const compiled = dialect.sqlToQuery(
			sql`select * from ${blogPosts} where ${getPublicPostSearchCondition("%draft%")}`,
		);

		assert.match(compiled.sql, /"blog_posts"\."is_unlisted" = \?/u);
		assert.match(compiled.sql, /"blog_posts"\."status" = \?/u);
		assert.ok(
			compiled.params.some((value) => value === 0 || value === false),
			"搜索过滤条件应排除匿名文章",
		);
		assert.ok(compiled.params.includes("published"));
		assert.ok(compiled.params.includes("scheduled"));
		assert.equal(
			compiled.params.filter((value) => value === "%draft%").length,
			3,
		);
	});

	test("匿名路径生成、随机短码、评论脱敏标识与爬虫指令符合预期", () => {
		assert.equal(buildPostPublicPath("hello", false), "/blog/hello");
		assert.equal(
			buildPostPublicPath("自我介绍", true),
			"/blog/u/%E8%87%AA%E6%88%91%E4%BB%8B%E7%BB%8D",
		);

		const shortKey = generateRandomPostShortKey(8);
		assert.match(shortKey, /^[a-z0-9]{8}$/u);
		assert.equal(generateRandomPostShortKey(10).length, 10);
		assert.equal(formatUnlistedGiscusTerm(" abc123 "), "Hidden #abc123");
		assert.equal(
			UNLISTED_ROBOTS_DIRECTIVE,
			"noindex, nofollow, noarchive, nosnippet",
		);
	});

	test("关键词过滤条件会覆盖标题、正文与摘要", () => {
		const compiled = dialect.sqlToQuery(
			sql`select * from ${blogPosts} where ${getPublicPostKeywordCondition("%astro%")}`,
		);

		assert.equal(
			compiled.params.filter((value) => value === "%astro%").length,
			3,
		);
		assert.match(compiled.sql, /"blog_posts"\."title" like \?/u);
		assert.match(compiled.sql, /"blog_posts"\."content" like \?/u);
		assert.match(compiled.sql, /"blog_posts"\."excerpt" like \?/u);
	});

	test("受保护资源响应头会禁用共享缓存", () => {
		const headers = buildProtectedAssetHeaders("image/png");

		assert.equal(headers["Content-Type"], "image/png");
		assert.equal(headers["Cache-Control"], "private, no-store, max-age=0");
		assert.equal(headers.Vary, "Cookie");
		assert.equal(headers.Pragma, "no-cache");
		assert.equal(headers["X-Content-Type-Options"], "nosniff");
	});
});

describe("源码回归保护", () => {
	test("公开文章详情页使用发布态过滤，搜索页改为 Pagefind 客户端检索", async () => {
		const [postPageSource, searchPageSource] = await Promise.all([
			readFile("src/pages/blog/[slug].astro", "utf8"),
			readFile("src/pages/search.astro", "utf8"),
		]);

		assert.match(postPageSource, /getPublicPostBySlugCondition/u);
		assert.match(postPageSource, /shouldCountPostViewOnce/u);
		assert.match(postPageSource, /buildPostViewDedupKey/u);
		assert.match(postPageSource, /VIEW_COUNT_DEDUP_TTL_SECONDS/u);
		assert.match(postPageSource, /env\.SESSION\.get/u);
		assert.match(postPageSource, /env\.SESSION\.put/u);
		assert.match(
			postPageSource,
			/viewCount:\s*sql`\$\{blogPosts\.viewCount\}\s*\+\s*1`/u,
		);
		assert.match(
			postPageSource,
			/backgroundMode:\s*blogPosts\.backgroundMode/u,
		);
		assert.match(
			postPageSource,
			/backgroundOverride=\{postBackgroundOverride\}/u,
		);
		assert.match(searchPageSource, /pagefind-search\.js/u);
		assert.match(searchPageSource, /pagefind-search-results/u);
	});

	test("主题切换组件不再包含内联脚本，并改由外置脚本接管", async () => {
		const [toggleSource, themeScriptSource, mediaRouteSource] =
			await Promise.all([
				readFile("src/components/ThemeToggle.astro", "utf8"),
				readFile("public/theme.js", "utf8"),
				readFile("src/admin/routes/media.ts", "utf8"),
			]);

		assert.ok(!toggleSource.includes("<script"));
		assert.match(themeScriptSource, /closest\("\.theme-toggle"\)/u);
		assert.match(themeScriptSource, /startViewTransition/u);
		assert.match(themeScriptSource, /data-theme-switching/u);
		assert.match(themeScriptSource, /clipPath/u);
		assert.match(mediaRouteSource, /buildProtectedAssetHeaders/u);
	});

	test("404 页面提供可交互终端彩蛋，并通过公开 AI 终端接口返回结果", async () => {
		const [notFoundPageSource, terminalScriptSource] = await Promise.all([
			readFile("src/pages/404.astro", "utf8"),
			readFile("public/not-found-terminal.js", "utf8"),
		]);

		assert.match(notFoundPageSource, /Astro\.response\.status = 404/u);
		assert.match(notFoundPageSource, /data-not-found-terminal="true"/u);
		assert.match(
			notFoundPageSource,
			/data-ai-endpoint="\/api\/ai\/terminal-404"/u,
		);
		assert.match(notFoundPageSource, /guest@404:~\$/u);
		assert.match(notFoundPageSource, /\/not-found-terminal\.js/u);
		assert.match(terminalScriptSource, /\/api\/ai\/terminal-404/u);
		assert.match(terminalScriptSource, /TERMINAL_CLEAR/u);
		assert.match(terminalScriptSource, /guest@404:\$\{cwd\}\$/u);
		assert.match(terminalScriptSource, /cwd,/u);
		assert.match(terminalScriptSource, /history:\s*terminalState\.history/u);
		assert.match(terminalScriptSource, /TERMINAL_STORAGE_KEY/u);
		assert.match(terminalScriptSource, /window\.localStorage/u);
		assert.match(terminalScriptSource, /buildTerminalHistoryMessage/u);
		assert.match(terminalScriptSource, /normalizeTerminalPath/u);
		assert.match(
			terminalScriptSource,
			/command\.toLowerCase\(\)\s*===\s*"clear"\s*\|\|\s*command\.toLowerCase\(\)\s*===\s*"cls"[\s\S]*terminalState\.history\s*=\s*\[\]/u,
		);
		assert.match(
			terminalScriptSource,
			/reply\s*===\s*"TERMINAL_CLEAR"[\s\S]*terminalState\.history\s*=\s*\[\]/u,
		);
		assert.match(terminalScriptSource, /astro:page-load/u);
	});

	test("文章卡片封面不再被额外高斯遮罩并保持满高显示", async () => {
		const [postCardSource, postCardStyleSource] = await Promise.all([
			readFile("src/components/PostCard.astro", "utf8"),
			readFile("src/styles/post-card.css", "utf8"),
		]);

		assert.ok(!postCardStyleSource.includes("transform: scale(0.88);"));
		assert.ok(
			!postCardStyleSource.includes(
				"backdrop-filter: blur(var(--post-card-cover-blur-effective))",
			),
		);
		assert.ok(!postCardSource.includes("post-card-cover-fallback"));
		assert.match(postCardSource, /post-card-no-cover/u);
		assert.match(postCardSource, /\{hasCover && \(/u);
		assert.match(postCardSource, /articleLengthLabel/u);
		assert.match(postCardSource, /articleReadingTimeLabel/u);
		assert.match(postCardSource, /class="post-card-eyebrow"/u);
		assert.match(postCardSource, /class="post-card-stats"/u);
		assert.match(postCardSource, /<span>\{articleLengthLabel\}<\/span>/u);
		assert.match(postCardSource, /<span>\{articleReadingTimeLabel\}<\/span>/u);
		assert.match(postCardStyleSource, /object-position: center;/u);
		assert.ok(!postCardStyleSource.includes("clip-path: polygon"));
	});

	test("首页与归档会计算阅读统计并分别以杂志卡片与编年史账本呈现", async () => {
		const [homeSource, archiveSource] = await Promise.all([
			readFile("src/pages/index.astro", "utf8"),
			readFile("src/pages/blog/index.astro", "utf8"),
		]);

		assert.match(homeSource, /estimateArticleReadStats/u);
		assert.match(archiveSource, /estimateArticleReadStats/u);
		assert.match(
			homeSource,
			/estimatedReadingMinutes=\{post\.estimatedReadingMinutes\}/u,
		);
		assert.match(archiveSource, /chronicle-ledger/u);
		assert.match(archiveSource, /chronicle-year-rail/u);
		assert.match(archiveSource, /chronicle-rail-year/u);
		assert.match(archiveSource, /issueNumber/u);
		assert.match(archiveSource, /\.chronicle-list:hover\s+\.chronicle-row/u);
		assert.match(archiveSource, /约 \{post\.estimatedReadingMinutes\} 分钟/u);
	});

	test("友链页采用独立 3D 通行证网格，仅保留申请入口并将申请表移到独立页面", async () => {
		const [friendsSource, applyPageSource] = await Promise.all([
			readFile("src/pages/friends.astro", "utf8"),
			readFile("src/pages/friends/apply.astro", "utf8"),
		]);

		assert.ok(friendsSource.includes('href="/friends/apply"'));
		assert.ok(friendsSource.includes('class="friend-pass-grid"'));
		assert.ok(friendsSource.includes('class="friend-pass glass-panel"'));
		assert.ok(friendsSource.includes("data-tilt-card"));
		assert.ok(!friendsSource.includes('action="/api/friend-links/apply"'));
		assert.ok(applyPageSource.includes('action="/api/friend-links/apply"'));
		assert.ok(
			friendsSource.includes(
				"--glass-panel-opacity: calc(var(--hero-card-opacity, 14) / 100);",
			),
		);
		assert.ok(
			friendsSource.includes(
				"--glass-panel-blur: var(--hero-card-blur, 18px);",
			),
		);
		assert.ok(
			applyPageSource.includes(
				"--glass-panel-opacity: calc(var(--hero-card-opacity, 14) / 100);",
			),
		);
		assert.ok(
			applyPageSource.includes(
				"--glass-panel-blur: var(--hero-card-blur, 18px);",
			),
		);
		assert.ok(applyPageSource.includes("站点简介（可选）"));
		assert.doesNotMatch(
			applyPageSource,
			/<textarea[^>]*name="description"[^>]*required/u,
		);
		assert.ok(
			applyPageSource.includes(
				"https://challenges.cloudflare.com/turnstile/v0/api.js",
			),
		);
		assert.ok(applyPageSource.includes('class="cf-turnstile"'));
		assert.ok(applyPageSource.includes("申请须知"));
		assert.ok(
			applyPageSource.includes("siteAppearanceSettings.friendApplyNotice"),
		);
		assert.ok(
			applyPageSource.includes('<p class="page-intro">{friendApplyNotice}</p>'),
		);
		assert.ok(applyPageSource.includes("white-space: pre-line;"));
	});

	test("友链申请接口会校验 Turnstile token", async () => {
		const source = await readFile("src/admin/routes/friend-links.ts", "utf8");

		assert.ok(source.includes("cf-turnstile-response"));
		assert.ok(
			source.includes(
				"https://challenges.cloudflare.com/turnstile/v0/siteverify",
			),
		);
		assert.match(source, /if \(!name \|\| !contact \|\| !siteUrl\)/u);
	});

	test("公共页面 CSP 放行 Turnstile 域名", async () => {
		const source = await readFile("src/middleware.ts", "utf8");
		assert.ok(source.includes("https://challenges.cloudflare.com"));
		assert.ok(source.includes('!normalizedPath.startsWith("/api/")'));
		assert.ok(source.includes("任何页面都可能成为 Pagefind WASM 的宿主文档"));
		assert.ok(source.includes("'wasm-unsafe-eval'"));
	});

	test("公共页面中间件会对首页/归档/友链启用边缘缓存，且页面降级分支禁止缓存污染", async () => {
		const [
			source,
			homeSource,
			postPageSource,
			archiveSource,
			friendsSource,
			baseLayoutSource,
		] = await Promise.all([
			readFile("src/middleware.ts", "utf8"),
			readFile("src/pages/index.astro", "utf8"),
			readFile("src/pages/blog/[slug].astro", "utf8"),
			readFile("src/pages/blog/index.astro", "utf8"),
			readFile("src/pages/friends.astro", "utf8"),
			readFile("src/layouts/Base.astro", "utf8"),
		]);
		assert.ok(source.includes("getEdgeCache"));
		assert.ok(source.includes("X-Edge-Cache"));
		assert.ok(source.includes("s-maxage"));
		assert.ok(source.includes('case "/blog"'));
		assert.ok(source.includes('case "/friends"'));
		assert.ok(source.includes("buildEdgeCacheKeyUrl"));
		assert.match(homeSource, /getSiteAppearance\(db\)\.catch\(/u);
		assert.match(postPageSource, /getSiteAppearance\(db\)\.catch\(/u);
		assert.ok(
			homeSource.includes(
				'Astro.response.headers.set("Cache-Control", "no-store")',
			),
		);
		assert.ok(
			postPageSource.includes(
				'Astro.response.headers.set("Cache-Control", "no-store")',
			),
		);
		assert.ok(
			archiveSource.includes(
				'Astro.response.headers.set("Cache-Control", "no-store")',
			),
		);
		assert.ok(
			friendsSource.includes(
				'Astro.response.headers.set("Cache-Control", "no-store")',
			),
		);
		assert.ok(
			baseLayoutSource.includes(
				'Astro.response.headers.set("Cache-Control", "no-store")',
			),
		);
	});

	test("搜索组件将标签筛选放入折叠面板并外显已选标签", async () => {
		const source = await readFile("src/components/Search.astro", "utf8");
		assert.ok(source.includes("search-tags-panel"));
		assert.ok(source.includes("search-selected-tags"));
		assert.ok(source.includes("search-selected-chip"));
		assert.ok(source.includes("调整标签（已选"));
	});

	test("搜索与表单占位文字使用主题自适应颜色变量，避免浅色背景下发灰难辨识", async () => {
		const [searchSource, globalStyleSource] = await Promise.all([
			readFile("src/components/Search.astro", "utf8"),
			readFile("src/styles/global.css", "utf8"),
		]);

		assert.ok(searchSource.includes("search-input::placeholder"));
		assert.ok(searchSource.includes("var(--color-text-placeholder)"));
		assert.ok(globalStyleSource.includes("--color-text-placeholder: #4b556a;"));
		assert.ok(globalStyleSource.includes("--color-text-placeholder: #b6c4dc;"));
		assert.match(
			globalStyleSource,
			/input::placeholder,\s*textarea::placeholder\s*\{[\s\S]*opacity:\s*1;/u,
		);
	});

	test("文章详情页支持左侧作者信息栏、目录导航并提供阅读去透明度开关", async () => {
		const [
			postLayoutSource,
			postPageSource,
			articleToggleScript,
			sidebarStickyScript,
		] = await Promise.all([
			readFile("src/layouts/Post.astro", "utf8"),
			readFile("src/pages/blog/[slug].astro", "utf8"),
			readFile("public/article-transparency-toggle.js", "utf8"),
			readFile("public/article-sidebar-sticky.js", "utf8"),
		]);

		assert.ok(postLayoutSource.includes("article-sidebar"));
		assert.ok(postLayoutSource.includes("article-sidebar-with-toc"));
		assert.ok(postLayoutSource.includes("article-profile-avatar"));
		assert.match(postLayoutSource, /aspect-ratio:\s*1\s*\/\s*1/u);
		assert.match(
			postLayoutSource,
			/\.article-sidebar:not\(\.article-sidebar-with-toc\)\s+\.article-profile\s*\{[^}]*position:\s*sticky/u,
		);
		assert.ok(postLayoutSource.includes("article-toc"));
		assert.ok(postLayoutSource.includes("toc-ruler-tick"));
		assert.ok(postLayoutSource.includes("article-sheet glass-panel"));
		assert.ok(postLayoutSource.includes("align-self: stretch;"));
		assert.ok(postLayoutSource.includes("align-content: start;"));
		assert.ok(postLayoutSource.includes("grid-auto-rows: max-content;"));
		assert.ok(postLayoutSource.includes("--article-profile-height: 0px;"));
		assert.ok(postLayoutSource.includes("--article-profile-shift: 0px;"));
		assert.ok(postLayoutSource.includes("data-article-transparency-toggle"));
		assert.ok(postLayoutSource.includes("article-transparency-toggle-compact"));
		assert.ok(postLayoutSource.includes("/article-transparency-toggle.js"));
		assert.ok(postLayoutSource.includes("/article-sidebar-sticky.js"));
		assert.ok(postLayoutSource.includes("article-opaque-mode"));
		assert.match(
			postLayoutSource,
			/\.article-sidebar-with-toc\s+\.article-profile\s*\{[^}]*position:\s*sticky/u,
		);
		assert.ok(postLayoutSource.includes("var(--article-sidebar-sticky-top) -"));
		assert.ok(postLayoutSource.includes("var(--article-profile-height)"));
		assert.ok(
			postLayoutSource.includes("translateY(var(--article-profile-shift))"),
		);
		assert.match(
			postLayoutSource,
			/\.article-toc\s*\{[^}]*position:\s*sticky/u,
		);
		assert.match(
			postLayoutSource,
			/\.article-toc\s*\{[^}]*top:\s*var\(--article-sidebar-sticky-top\)/u,
		);
		assert.doesNotMatch(
			postLayoutSource,
			/\.article-toc\s*\{[^}]*overflow:\s*auto/u,
		);
		assert.doesNotMatch(
			postLayoutSource,
			/\.article-sidebar\s*\{[^}]*position:\s*sticky/u,
		);
		assert.ok(postLayoutSource.includes("orientation: portrait"));
		assert.ok(postPageSource.includes("articleSidebarAvatarPath"));
		assert.ok(postPageSource.includes("getSiteAppearance"));
		assert.ok(postPageSource.includes("renderSafeMarkdownWithToc"));
		assert.ok(postPageSource.includes("toc={toc}"));
		assert.ok(articleToggleScript.includes("articleOpaqueMode"));
		assert.ok(articleToggleScript.includes("querySelectorAll"));
		assert.ok(articleToggleScript.includes("astro:page-load"));
		assert.ok(articleToggleScript.includes("startViewTransition"));
		assert.ok(
			articleToggleScript.includes("data-article-transparency-switching"),
		);
		assert.ok(articleToggleScript.includes("clipPath"));
		assert.ok(sidebarStickyScript.includes("article-sidebar-with-toc"));
		assert.ok(sidebarStickyScript.includes("article-toc"));
		assert.ok(sidebarStickyScript.includes("--article-profile-height"));
		assert.ok(sidebarStickyScript.includes("--article-profile-shift"));
		assert.ok(sidebarStickyScript.includes('window.addEventListener("scroll"'));
		assert.ok(sidebarStickyScript.includes("ResizeObserver"));
		assert.ok(sidebarStickyScript.includes("astro:page-load"));
	});

	test("文章代码块启用 Mac 终端样式增强与复制按钮脚本", async () => {
		const [baseLayoutSource, scriptSource, globalStyleSource] =
			await Promise.all([
				readFile("src/layouts/Base.astro", "utf8"),
				readFile("public/code-block-enhance.js", "utf8"),
				readFile("src/styles/global.css", "utf8"),
			]);

		assert.ok(baseLayoutSource.includes("/code-block-enhance.js"));
		assert.ok(scriptSource.includes("prose-code-block"));
		assert.ok(scriptSource.includes("prose-code-head"));
		assert.ok(scriptSource.includes("prose-code-copy"));
		assert.ok(scriptSource.includes("code-window-dot-close"));
		assert.ok(scriptSource.includes("code-window-dot-minimize"));
		assert.ok(scriptSource.includes("code-window-dot-zoom"));
		assert.ok(scriptSource.includes("language-"));
		assert.ok(globalStyleSource.includes(".prose .prose-code-head"));
		assert.ok(globalStyleSource.includes(".prose .code-window-dot"));
		assert.ok(globalStyleSource.includes(".prose .prose-code-copy"));
		assert.ok(globalStyleSource.includes(".prose .prose-code-block pre"));
	});

	test("全局字体配置会加载文楷与分层英文字体", async () => {
		const [globalStyleSource, packageSource] = await Promise.all([
			readFile("src/styles/global.css", "utf8"),
			readFile("package.json", "utf8"),
		]);
		const dependencies =
			(
				JSON.parse(packageSource) as {
					dependencies?: Record<string, string>;
				}
			).dependencies ?? {};

		assert.ok(dependencies["lxgw-wenkai-webfont"]);
		assert.ok(dependencies["@fontsource-variable/lora"]);
		assert.ok(dependencies["@fontsource/cormorant-garamond"]);
		assert.ok(dependencies["@fontsource/shippori-mincho"]);
		assert.ok(dependencies["@fontsource/space-grotesk"]);
		assert.ok(
			globalStyleSource.includes(
				'@import "@fontsource-variable/lora/wght.css";',
			),
		);
		assert.ok(
			globalStyleSource.includes(
				'@import "@fontsource-variable/lora/wght-italic.css";',
			),
		);
		assert.ok(
			globalStyleSource.includes(
				'@import "@fontsource/cormorant-garamond/500-italic.css";',
			),
		);
		assert.ok(
			globalStyleSource.includes(
				'@import "@fontsource/shippori-mincho/400.css";',
			),
		);
		assert.ok(
			globalStyleSource.includes(
				'@import "@fontsource/shippori-mincho/700.css";',
			),
		);
		assert.ok(
			globalStyleSource.includes(
				'@import "@fontsource/space-grotesk/700.css";',
			),
		);
		assert.ok(globalStyleSource.includes('--font-serif-body: "Lora Variable"'));
		assert.ok(globalStyleSource.includes("--font-serif-em:"));
		assert.ok(globalStyleSource.includes('"Cormorant Garamond"'));
		assert.ok(globalStyleSource.includes('--font-strong: "Space Grotesk"'));
		assert.match(
			globalStyleSource,
			/--font-serif-body:\s*"Lora Variable",\s*"LXGW WenKai",\s*"Shippori Mincho",\s*serif;/u,
		);
		assert.match(
			globalStyleSource,
			/--font-serif-em:\s*"Cormorant Garamond",\s*"LXGW WenKai",\s*"Shippori Mincho",\s*serif;/u,
		);
		assert.match(
			globalStyleSource,
			/--font-strong:\s*"Space Grotesk",\s*"LXGW WenKai",\s*"Shippori Mincho",\s*sans-serif;/u,
		);
		assert.ok(globalStyleSource.includes("body {"));
		assert.match(
			globalStyleSource,
			/body\s*\{[\s\S]*?font-family:\s*var\(--font-serif-body\);/u,
		);
		assert.ok(globalStyleSource.includes(".prose p {"));
		assert.ok(globalStyleSource.includes(".prose blockquote {"));
		assert.ok(globalStyleSource.includes(".prose blockquote > :first-child {"));
		assert.ok(globalStyleSource.includes(".prose blockquote > :last-child {"));
		assert.ok(globalStyleSource.includes(".prose em {"));
		assert.ok(globalStyleSource.includes(".prose strong {"));
	});

	test("后台文章变更会触发可选部署钩子", async () => {
		const [postRouteSource, deployHookSource, workflowSource] =
			await Promise.all([
				readFile("src/admin/routes/posts.ts", "utf8"),
				readFile("src/admin/lib/deploy-hook.ts", "utf8"),
				readFile(".github/workflows/auto-deploy-from-admin.yml", "utf8"),
			]);

		assert.ok(postRouteSource.includes("triggerDeployHook"));
		assert.ok(postRouteSource.includes("post-created"));
		assert.ok(postRouteSource.includes("post-updated"));
		assert.ok(postRouteSource.includes("post-deleted"));
		assert.ok(deployHookSource.includes("AUTO_DEPLOY_WEBHOOK_URL"));
		assert.ok(deployHookSource.includes("x-deploy-token"));
		assert.ok(deployHookSource.includes("authorization"));
		assert.ok(deployHookSource.includes("Bearer"));
		assert.ok(workflowSource.includes("repository_dispatch"));
		assert.ok(workflowSource.includes("rebuild-search-index"));
		assert.ok(workflowSource.includes("npm run deploy"));
	});

	test("公开与匿名文章详情页未命中时均重写到 404，中间件对匿名路径禁用边缘缓存并注入隐私响应头", async () => {
		const [publicPostSource, unlistedPostSource, middlewareSource] =
			await Promise.all([
				readFile("src/pages/blog/[slug].astro", "utf8"),
				readFile("src/pages/blog/u/[slug].astro", "utf8"),
				readFile("src/middleware.ts", "utf8"),
			]);

		assert.match(publicPostSource, /Astro\.rewrite\("\/404"\)/u);
		assert.match(unlistedPostSource, /getUnlistedPostBySlugCondition/u);
		assert.match(unlistedPostSource, /Astro\.rewrite\("\/404"\)/u);
		assert.match(unlistedPostSource, /UNLISTED_ROBOTS_DIRECTIVE/u);
		assert.match(unlistedPostSource, /no-referrer/u);

		assert.match(middlewareSource, /pathname\.startsWith\("\/blog\/u\/"\)/u);
		assert.match(
			middlewareSource,
			/if\s*\(isUnlistedBlogPath\(pathname\)\)\s*\{\s*return 0;\s*\}/u,
		);
		assert.match(
			middlewareSource,
			/unlistedPath \? "no-referrer" : "strict-origin-when-cross-origin"/u,
		);
		assert.match(
			middlewareSource,
			/response\.headers\.set\("X-Robots-Tag",\s*UNLISTED_ROBOTS_DIRECTIVE\)/u,
		);
		assert.match(
			middlewareSource,
			/NON_PRIMARY_HOST_ROBOTS_DIRECTIVE\s*=\s*"noindex, nofollow"/u,
		);
		assert.match(middlewareSource, /resolveEffectivePrimaryDomain/u);
		assert.match(middlewareSource, /shouldApplyNonPrimaryRobotsTag/u);
	});

	test("后台文章创建与编辑支持多粒度发布日期（年/整月/精确日），且归档页对整月文章仅展示月份刻度", async () => {
		const [postRouteSource, archiveSource, postLayoutSource, postCardSource] =
			await Promise.all([
				readFile("src/admin/routes/posts.ts", "utf8"),
				readFile("src/pages/blog/index.astro", "utf8"),
				readFile("src/layouts/Post.astro", "utf8"),
				readFile("src/components/PostCard.astro", "utf8"),
			]);

		assert.match(postRouteSource, /parsePublishedDateInput\(\{/u);
		assert.match(postRouteSource, /year:\s*body\.publishedYear/u);
		assert.match(postRouteSource, /month:\s*body\.publishedMonth/u);
		assert.match(postRouteSource, /day:\s*body\.publishedDay/u);
		assert.match(
			postRouteSource,
			/postInput\.status === "published" \? \(postInput\.publishedAt \?\? now\) : null/u,
		);
		assert.match(
			postRouteSource,
			/postInput\.publishedAt \?\?\s*\(existing\.status === "published"/u,
		);
		assert.match(postRouteSource, /publishedDatePrecision,/u);
		assert.match(
			archiveSource,
			/normalizedPrecision === "month"[\s\S]*?monthDayLabel:\s*`\$\{Number\(month\)\}月`/u,
		);
		assert.match(
			archiveSource,
			/normalizedPrecision === "year"[\s\S]*?monthDayLabel:\s*`\$\{Number\(year\)\}年`/u,
		);
		assert.match(postLayoutSource, /data-date-precision=/u);
		assert.match(postCardSource, /data-date-precision=/u);
	});

	test("移动端与窄屏网格容器使用 minmax(0, 1fr) 与 min-width: 0，防止代码块或长文本将正文顶出容器外", async () => {
		const [
			globalStyleSource,
			postLayoutSource,
			headerSource,
			homeSource,
			archiveSource,
		] = await Promise.all([
			readFile("src/styles/global.css", "utf8"),
			readFile("src/layouts/Post.astro", "utf8"),
			readFile("src/components/Header.astro", "utf8"),
			readFile("src/pages/index.astro", "utf8"),
			readFile("src/pages/blog/index.astro", "utf8"),
		]);

		assert.match(
			globalStyleSource,
			/\.site-main\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/u,
		);
		assert.match(
			globalStyleSource,
			/:not\(pre\)\s*>\s*code\s*\{[^}]*overflow-wrap:\s*anywhere/u,
		);
		assert.match(
			globalStyleSource,
			/\.prose\s*\{[^}]*min-width:\s*0;[^}]*overflow-wrap:\s*break-word/su,
		);
		assert.match(
			postLayoutSource,
			/\.article-sheet\s*\{[^}]*min-width:\s*0;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/su,
		);
		assert.match(
			postLayoutSource,
			/\.article-hero\s*\{[^}]*min-width:\s*0;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/su,
		);
		assert.doesNotMatch(postLayoutSource, /grid-template-columns:\s*1fr;/u);
		assert.doesNotMatch(homeSource, /grid-template-columns:\s*1fr;/u);
		assert.doesNotMatch(archiveSource, /grid-template-columns:\s*1fr;/u);
		assert.match(
			headerSource,
			/:global\(html:not\(\[data-nav-condensed\]\)\)\s+\.nav-reading-pill\s*\{\s*display:\s*none;/u,
		);
	});
});
