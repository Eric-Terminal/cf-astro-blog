import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import { adminLayout } from "../../src/admin/views/layout";
import { loginPage } from "../../src/admin/views/login";
import { postEditorPage } from "../../src/admin/views/posts/editor";
import { postsListPage } from "../../src/admin/views/posts/list";

describe("后台界面风格保护", () => {
	test("后台布局会渲染浮层骨架和当前导航态", () => {
		const html = adminLayout("文章", "<h1>文章</h1>", {
			csrfToken: "csrf-token",
		});

		assert.match(html, /class="admin-shell"/u);
		assert.match(html, /class="sidebar-panel"/u);
		assert.match(html, /class="admin-workspace"/u);
		assert.doesNotMatch(html, /主页同款视觉/u);
		assert.match(html, /class="admin-toolbar"/u);
		assert.match(html, /href="\/api\/admin\/posts" class="active"/u);
		assert.match(html, /href="\/api\/admin\/mentions"/u);
		assert.match(html, /sidebar-nav-icon/u);
		assert.match(html, />提及</u);
		assert.match(html, /theme-toggle/u);
		assert.match(html, /退出登录/u);
		assert.ok(!html.includes("#4f46e5"));
	});

	test("登录页会使用前台风格并保留 GitHub OAuth 入口", () => {
		const html = loginPage({ oauthEnabled: true });

		assert.match(html, /class="entry-shell"/u);
		assert.match(html, /theme-toggle/u);
		assert.match(html, /返回首页/u);
		assert.match(html, /欢迎回来/u);
		assert.match(html, /GitHub/u);
		assert.match(html, /\/api\/auth\/github/u);
		assert.doesNotMatch(html, /站点管理入口/u);
		assert.ok(!html.includes("允许访问账号"));
		assert.ok(!html.includes("#4f46e5"));
	});

	test("外观页提供顶部状态栏与首页文案编辑入口", async () => {
		const source = await readFile("src/admin/routes/appearance.ts", "utf8");

		assert.match(source, /headerSubtitle/u);
		assert.match(source, /data-link-add="nav"/u);
		assert.match(source, /navLinkLabel/u);
		assert.match(source, /navLinkHref/u);
		assert.match(source, /data-link-add="hero"/u);
		assert.match(source, /heroActionLabel/u);
		assert.match(source, /heroActionHref/u);
		assert.match(source, /heroTitle/u);
		assert.match(source, /heroIntro/u);
		assert.match(source, /heroMainImagePath/u);
		assert.match(source, /heroSignalHeading/u);
		assert.match(source, /heroSignalImagePath/u);
		assert.match(source, /heroSignalChip1/u);
		assert.match(source, /heroSignalChip2/u);
		assert.match(source, /heroSignalChip3/u);
		assert.match(source, /articleSidebarAvatarPath/u);
		assert.match(source, /articleSidebarName/u);
		assert.match(source, /articleSidebarBadge/u);
		assert.match(source, /articleSidebarBio/u);
		assert.match(source, /aiInternalEnabled/u);
		assert.match(source, /aiInternalBaseUrl/u);
		assert.match(source, /aiInternalApiKey/u);
		assert.match(source, /aiInternalModel/u);
		assert.match(source, /aiPublicEnabled/u);
		assert.match(source, /aiPublicBaseUrl/u);
		assert.match(source, /aiPublicApiKey/u);
		assert.match(source, /aiPublicModel/u);
		assert.match(source, /mcpEnabled/u);
		assert.match(source, /启用 MCP 接口/u);
		assert.match(source, /name="primaryDomain"/u);
		assert.match(source, /主域名收录保护/u);
		assert.match(source, /resolveEffectivePrimaryDomain/u);
		assert.doesNotMatch(
			source,
			/value="\$\{escapeAttribute\(aiSettings\.internal\.apiKey\)\}"/u,
		);
		assert.doesNotMatch(
			source,
			/value="\$\{escapeAttribute\(aiSettings\.public\.apiKey\)\}"/u,
		);
		assert.match(source, /留空表示不修改当前 Key/u);
		assert.match(source, /Cloudflare Secret/u);
	});

	test("文章封面上传会回填隐藏字段用于持久化保存", async () => {
		const editorSource = await readFile(
			"src/admin/views/posts/editor.ts",
			"utf8",
		);
		const adminScriptSource = await readFile("public/admin.js", "utf8");

		assert.match(editorSource, /data-cover-key-input="true"/u);
		assert.match(adminScriptSource, /\[data-cover-key-input='true'\]/u);
		assert.match(adminScriptSource, /uploader\.closest\("\.form-group"\)/u);
		assert.match(adminScriptSource, /resolveEditorPostMediaScope/u);
		assert.match(adminScriptSource, /uploadKind: "cover"/u);
		assert.match(adminScriptSource, /uploadKind: "content"/u);
	});

	test("文章编辑页支持背景来源切换、自定义背景上传和背景参数滑块", async () => {
		const [editorSource, adminScriptSource, postsRouteSource] =
			await Promise.all([
				readFile("src/admin/views/posts/editor.ts", "utf8"),
				readFile("public/admin.js", "utf8"),
				readFile("src/admin/routes/posts.ts", "utf8"),
			]);

		assert.match(editorSource, /name="backgroundMode"/u);
		assert.match(editorSource, /跟随站点全局背景/u);
		assert.match(editorSource, /使用封面图作为背景/u);
		assert.match(editorSource, /上传自定义背景图/u);
		assert.match(editorSource, /data-post-background-custom-wrap="true"/u);
		assert.match(editorSource, /data-post-background-uploader="true"/u);
		assert.match(editorSource, /data-post-background-key-input="true"/u);
		assert.match(
			editorSource,
			/data-post-background-control="backgroundTransparency"/u,
		);
		assert.match(
			editorSource,
			/data-post-background-control="backgroundScale"/u,
		);
		assert.match(
			editorSource,
			/data-post-background-control="backgroundPositionY"/u,
		);
		assert.match(adminScriptSource, /syncPostBackgroundModeVisibility/u);
		assert.match(adminScriptSource, /data-post-background-uploader='true'/u);
		assert.match(adminScriptSource, /syncEditorPostBackgroundPreviewFromKey/u);
		assert.match(adminScriptSource, /uploadFile = async \(file\) =>/u);
		assert.match(adminScriptSource, /背景图上传成功/u);
		assert.match(postsRouteSource, /backgroundModeRaw/u);
		assert.match(postsRouteSource, /backgroundImageKeyRaw/u);
		assert.match(postsRouteSource, /postInput\.backgroundMode/u);
		assert.match(postsRouteSource, /postInput\.backgroundScale/u);
	});

	test("文章编辑页状态与分类联动使用隐藏显示逻辑，并提供独立年月日发布日期输入", async () => {
		const [editorSource, adminScriptSource] = await Promise.all([
			readFile("src/admin/views/posts/editor.ts", "utf8"),
			readFile("public/admin.js", "utf8"),
		]);

		assert.ok(editorSource.includes("schedule-field"));
		assert.ok(editorSource.includes("published-date-field"));
		assert.ok(editorSource.includes("is-hidden"));
		assert.match(editorSource, /new-category-wrap is-hidden/u);
		assert.match(editorSource, /name="publishedYear"/u);
		assert.match(editorSource, /name="publishedMonth"/u);
		assert.match(editorSource, /name="publishedDay"/u);
		assert.match(editorSource, /name="publishedTime"/u);
		assert.match(editorSource, /data-published-year-input="true"/u);
		assert.match(editorSource, /data-published-month-input="true"/u);
		assert.match(editorSource, /data-published-day-input="true"/u);
		assert.match(editorSource, /data-published-time-input="true"/u);
		assert.ok(
			adminScriptSource.includes('classList.toggle("is-hidden", !isScheduled)'),
		);
		assert.ok(
			adminScriptSource.includes('classList.toggle("is-hidden", !isPublished)'),
		);
		assert.match(adminScriptSource, /syncPublishedDateFieldVisibility/u);
		assert.match(adminScriptSource, /syncPublishedTimeInputVisibility/u);
		assert.match(
			adminScriptSource,
			/publishedYear: getEditorFieldValue\("publishedYear"\)/u,
		);
		assert.match(
			adminScriptSource,
			/publishedMonth: getEditorFieldValue\("publishedMonth"\)/u,
		);
		assert.match(
			adminScriptSource,
			/publishedDay: getEditorFieldValue\("publishedDay"\)/u,
		);
		assert.ok(
			adminScriptSource.includes(
				'classList.toggle("is-hidden", !isCreatingNew)',
			),
		);

		// 验证整月文章在编辑页渲染时保留年月并将“日”留空，且后台列表按“2026年12月”展示
		const monthEditorHtml = postEditorPage({
			post: {
				id: 42,
				title: "2026年12月随记",
				slug: "dec-2026-notes",
				content: "## 12月1日\n短记",
				excerpt: null,
				status: "published",
				publishAt: "2026-12-31T15:59:59.998Z",
				publishedAt: "2026-12-31T15:59:59.998Z",
				publishedDatePrecision: "month",
				featuredImageKey: null,
				featuredImageAlt: null,
				backgroundMode: "global",
				backgroundImageKey: null,
				backgroundOpacity: 72,
				backgroundBlur: 24,
				backgroundScale: 112,
				backgroundPositionX: 50,
				backgroundPositionY: 50,
				isPinned: false,
				pinnedOrder: 100,
				isUnlisted: false,
				unlistedCommentKey: null,
				metaTitle: null,
				metaDescription: null,
				metaKeywords: null,
				canonicalUrl: null,
				categoryId: null,
				authorName: "Eric-Terminal",
				viewCount: 0,
				createdAt: "2026-12-01T00:00:00.000Z",
				updatedAt: "2026-12-01T00:00:00.000Z",
			},
			categories: [],
			tags: [],
			defaultAuthorName: "Eric-Terminal",
			csrfToken: "csrf-token",
		});
		assert.match(monthEditorHtml, /id="publishedYear"[\s\S]*?value="2026"/u);
		assert.match(monthEditorHtml, /id="publishedMonth"[\s\S]*?value="12"/u);
		assert.match(monthEditorHtml, /id="publishedDay"[\s\S]*?value=""/u);
		assert.match(
			monthEditorHtml,
			/class="published-time-row is-hidden"\s+data-published-time-wrap="true"/u,
		);

		const listHtml = postsListPage(
			[
				{
					id: 42,
					title: "2026年12月随记",
					slug: "dec-2026-notes",
					status: "published",
					isPinned: false,
					pinnedOrder: 100,
					isUnlisted: false,
					publishedAt: "2026-12-31T15:59:59.998Z",
					publishedDatePrecision: "month",
					viewCount: 5,
					createdAt: "2026-12-01T00:00:00.000Z",
					categoryName: "随记",
				},
			],
			[],
			[],
			"csrf-token",
		);
		assert.match(listHtml, /<td>2026年12月<\/td>/u);
	});

	test("文章编辑页支持首页置顶开关与置顶顺序输入", async () => {
		const [editorSource, listSource] = await Promise.all([
			readFile("src/admin/views/posts/editor.ts", "utf8"),
			readFile("src/admin/views/posts/list.ts", "utf8"),
		]);

		assert.match(editorSource, /name="isPinned"/u);
		assert.match(editorSource, /name="pinnedOrder"/u);
		assert.match(editorSource, /首页置顶文章/u);
		assert.match(listSource, /置顶/u);
		assert.match(listSource, /置顶 #/u);
	});

	test("文章编辑页提供独立作者输入，并避免直接写入 GitHub 登录名", async () => {
		const [editorSource, postsRouteSource] = await Promise.all([
			readFile("src/admin/views/posts/editor.ts", "utf8"),
			readFile("src/admin/routes/posts.ts", "utf8"),
		]);

		assert.match(editorSource, /name="authorName"/u);
		assert.match(editorSource, /不会使用 GitHub 登录名/u);
		assert.match(postsRouteSource, /authorName:\s*postInput\.authorName/u);
		assert.doesNotMatch(postsRouteSource, /authorName:\s*session\.username/u);
	});

	test("文章编辑页提供 Markdown 实时预览区域", async () => {
		const [editorSource, adminScriptSource, layoutSource] = await Promise.all([
			readFile("src/admin/views/posts/editor.ts", "utf8"),
			readFile("public/admin.js", "utf8"),
			readFile("src/admin/views/layout.ts", "utf8"),
		]);

		assert.match(editorSource, /data-markdown-preview="true"/u);
		assert.match(editorSource, /markdown-editor-shell/u);
		assert.match(editorSource, /data-editor-draft-scope=/u);
		assert.match(editorSource, /data-draft-status="true"/u);
		assert.match(editorSource, /data-draft-restore="true"/u);
		assert.match(adminScriptSource, /\[data-markdown-preview='true'\]/u);
		assert.match(adminScriptSource, /renderMarkdownPreview/u);
		assert.match(adminScriptSource, /extractPreviewSpoilerShortcodes/u);
		assert.match(adminScriptSource, /EDITOR_DRAFT_STORAGE_PREFIX/u);
		assert.match(adminScriptSource, /initEditorDraft/u);
		assert.match(layoutSource, /markdown-preview-body/u);
		assert.match(layoutSource, /markdown-preview-spoiler/u);
		assert.match(
			layoutSource,
			/markdown-preview-body blockquote > :first-child/u,
		);
		assert.match(
			layoutSource,
			/markdown-preview-body blockquote > :last-child/u,
		);
		assert.match(layoutSource, /draft-toolbar/u);
	});

	test("文章编辑页支持手动触发 AI 生成摘要与 SEO 并回填表单", async () => {
		const [editorSource, adminScriptSource] = await Promise.all([
			readFile("src/admin/views/posts/editor.ts", "utf8"),
			readFile("public/admin.js", "utf8"),
		]);

		assert.match(editorSource, /data-ai-seo-generate="true"/u);
		assert.match(
			editorSource,
			/data-ai-seo-endpoint="\/api\/admin\/posts\/ai-seo"/u,
		);
		assert.match(editorSource, /data-ai-seo-status/u);
		assert.match(adminScriptSource, /triggerAiSeoGeneration/u);
		assert.match(adminScriptSource, /applyGeneratedSeoFieldsToEditor/u);
		assert.match(adminScriptSource, /AI 已回填/u);
	});

	test("文章列表提供取消定时和历史分类标签删除入口", async () => {
		const source = await readFile("src/admin/views/posts/list.ts", "utf8");

		assert.match(source, /cancel-schedule/u);
		assert.match(source, /历史分类管理/u);
		assert.match(source, /历史标签管理/u);
		assert.ok(source.includes("/api/admin/posts/categories/"));
		assert.ok(source.includes("/api/admin/posts/tags/"));
	});

	test("外观页首屏图片预留位支持拖拽上传并自动回填路径", async () => {
		const [appearanceSource, adminScriptSource] = await Promise.all([
			readFile("src/admin/routes/appearance.ts", "utf8"),
			readFile("public/admin.js", "utf8"),
		]);

		assert.match(appearanceSource, /data-hero-image-uploader="true"/u);
		assert.match(appearanceSource, /data-hero-image-dropzone="true"/u);
		assert.match(appearanceSource, /data-hero-image-path-input="true"/u);
		assert.match(appearanceSource, /data-hero-image-file-input="true"/u);
		assert.match(appearanceSource, /\/api\/admin\/media\/upload-async/u);
		assert.match(adminScriptSource, /\[data-hero-image-uploader='true'\]/u);
		assert.match(adminScriptSource, /首屏图片上传成功/u);
	});

	test("外观页背景图支持预览并与键名输入联动", async () => {
		const [appearanceSource, adminScriptSource] = await Promise.all([
			readFile("src/admin/routes/appearance.ts", "utf8"),
			readFile("public/admin.js", "utf8"),
		]);

		assert.match(
			appearanceSource,
			/data-appearance-background-key-input="true"/u,
		);
		assert.match(
			appearanceSource,
			/data-appearance-background-preview="true"/u,
		);
		assert.match(adminScriptSource, /resolveAppearanceBackgroundPreviewUrl/u);
		assert.match(adminScriptSource, /setAppearanceBackgroundPreviewValue/u);
		assert.match(
			adminScriptSource,
			/\[data-appearance-background-key-input='true'\]/u,
		);
		assert.match(
			adminScriptSource,
			/\[data-appearance-background-preview='true'\]/u,
		);
	});

	test("外观页右侧卡片图片支持拖拽上传并自动回填路径", async () => {
		const [appearanceSource, adminScriptSource] = await Promise.all([
			readFile("src/admin/routes/appearance.ts", "utf8"),
			readFile("public/admin.js", "utf8"),
		]);

		assert.match(appearanceSource, /data-signal-image-uploader="true"/u);
		assert.match(appearanceSource, /data-signal-image-dropzone="true"/u);
		assert.match(appearanceSource, /data-signal-image-path-input="true"/u);
		assert.match(appearanceSource, /data-signal-image-file-input="true"/u);
		assert.match(adminScriptSource, /\[data-signal-image-uploader='true'\]/u);
		assert.match(adminScriptSource, /右侧卡片图片上传成功/u);
	});

	test("外观页透明度与模糊参数统一为 0-100 透明度语义，并绑定完整滑块监听", async () => {
		const [appearanceSource, adminScriptSource] = await Promise.all([
			readFile("src/admin/routes/appearance.ts", "utf8"),
			readFile("public/admin.js", "utf8"),
		]);

		assert.match(appearanceSource, /背景透明度/u);
		assert.match(
			appearanceSource,
			/id="backgroundTransparency"[\s\S]*min="0" max="100"/u,
		);
		assert.match(
			appearanceSource,
			/id="heroCardTransparency"[\s\S]*min="0" max="100"/u,
		);
		assert.match(
			appearanceSource,
			/id="articlePanelTransparency"[\s\S]*min="0" max="100"/u,
		);
		assert.match(
			appearanceSource,
			/id="backgroundBlur"[\s\S]*min="0" max="60"/u,
		);
		assert.match(appearanceSource, /id="heroCardBlur"[\s\S]*min="0" max="48"/u);
		assert.match(
			appearanceSource,
			/id="articlePanelBlur"[\s\S]*min="0" max="48"/u,
		);
		assert.match(appearanceSource, /convertTransparencyToOpacity/u);

		assert.ok(
			adminScriptSource.includes(
				'[data-appearance-control="backgroundTransparency"]',
			),
		);
		assert.ok(
			adminScriptSource.includes(
				'[data-appearance-control="articlePanelTransparency"]',
			),
		);
		assert.ok(
			adminScriptSource.includes(
				'[data-appearance-control="articlePanelBlur"]',
			),
		);
		assert.match(adminScriptSource, /name === "articlePanelBlur"/u);
	});

	test("媒体文件读取与删除使用通配参数提取键名，避免 /api 前缀重写误删", async () => {
		const [mediaRouteSource, layoutSource] = await Promise.all([
			readFile("src/admin/routes/media.ts", "utf8"),
			readFile("src/admin/views/layout.ts", "utf8"),
		]);

		assert.match(mediaRouteSource, /media\.get\("\/file\/\*"/u);
		assert.match(mediaRouteSource, /media\.post\("\/delete\/\*"/u);
		assert.match(mediaRouteSource, /extractWildcardMediaKey/u);
		assert.match(mediaRouteSource, /uploadScope/u);
		assert.match(mediaRouteSource, /uploadKind/u);
		assert.ok(
			mediaRouteSource.includes(`posts/\${uploadScope}/\${uploadKind}`),
		);
		assert.match(mediaRouteSource, /media-directory/u);
		assert.match(layoutSource, /\.media-directory/u);
		assert.ok(mediaRouteSource.includes('c.req.param("0")'));
		assert.ok(mediaRouteSource.includes('"/admin/media/file/"'));
		assert.ok(mediaRouteSource.includes('"/admin/media/delete/"'));
		assert.ok(mediaRouteSource.includes('replace(/^\\/+/u, "")'));
		assert.ok(
			!mediaRouteSource.includes(
				'c.req.path.replace("/api/admin/media/file/", "")',
			),
		);
		assert.ok(
			!mediaRouteSource.includes(
				'c.req.path.replace("/api/admin/media/delete/", "")',
			),
		);
	});

	test("友链与提及审核页支持一键操作与紧凑队列布局", async () => {
		const [friendsSource, mentionsSource, layoutSource] = await Promise.all([
			readFile("src/admin/routes/friends.ts", "utf8"),
			readFile("src/admin/routes/mentions.ts", "utf8"),
			readFile("src/admin/views/layout.ts", "utf8"),
		]);

		assert.match(friendsSource, /friend-queue-item/u);
		assert.match(friendsSource, /friendsRoutes\.post\("\/:id\/status"/u);
		assert.match(friendsSource, /renderQuickActions/u);
		assert.match(friendsSource, /filter-tabs/u);
		assert.match(friendsSource, /form-textarea-sm/u);
		assert.match(friendsSource, /review-card-body/u);
		assert.match(mentionsSource, /mention-queue-item/u);
		assert.match(mentionsSource, /quick-actions/u);
		assert.match(mentionsSource, /filter-tabs/u);
		assert.match(mentionsSource, /review-card-body/u);
		assert.match(friendsSource, /toLocaleString\("zh-CN"/u);
		assert.match(mentionsSource, /toLocaleString\("zh-CN"/u);
		assert.match(layoutSource, /\.review-card/u);
		assert.match(layoutSource, /\.friend-queue-head/u);
		assert.match(layoutSource, /\.form-textarea-sm/u);
		assert.match(layoutSource, /\.btn-success-solid/u);
		assert.match(layoutSource, /\.filter-tabs/u);
		assert.match(layoutSource, /\.review-item-value/u);
		assert.match(layoutSource, /\.appearance-inline-grid/u);
	});

	test("后台工作室增强提供快捷命令面板、沉浸式写作工具栏与外观实时预览", async () => {
		const layoutHtml = adminLayout("控制台", "<h1>控制台</h1>", {
			csrfToken: "csrf-token",
		});
		const [
			editorSource,
			listSource,
			appearanceSource,
			mediaSource,
			studioScriptSource,
		] = await Promise.all([
			readFile("src/admin/views/posts/editor.ts", "utf8"),
			readFile("src/admin/views/posts/list.ts", "utf8"),
			readFile("src/admin/routes/appearance.ts", "utf8"),
			readFile("src/admin/routes/media.ts", "utf8"),
			readFile("public/admin-studio.js", "utf8"),
		]);

		// 全局侧栏快捷写作、命令面板与 Toast 容器
		assert.match(layoutHtml, /sidebar-compose-btn/u);
		assert.match(layoutHtml, /data-admin-cmd-backdrop/u);
		assert.match(layoutHtml, /data-admin-toast-root/u);
		assert.match(layoutHtml, /\/admin-studio\.js/u);

		// 文章编辑器吸顶操作栏、三态视图切换、Markdown 工具栏与专注模式
		assert.match(editorSource, /editor-studio-bar/u);
		assert.match(editorSource, /data-editor-view-btn="split"/u);
		assert.match(editorSource, /data-editor-view-btn="write"/u);
		assert.match(editorSource, /data-editor-view-btn="preview"/u);
		assert.match(editorSource, /data-editor-inspector-toggle/u);
		assert.match(editorSource, /data-editor-zen-toggle/u);
		assert.match(editorSource, /data-md-action="codeblock"/u);
		assert.match(editorSource, /data-md-action="image"/u);
		assert.match(editorSource, /data-pinned-order-wrap/u);
		assert.match(editorSource, /data-seo-details="true"/u);

		// 文章列表即时筛选与折叠分类标签抽屉
		assert.match(listSource, /data-posts-filter-root/u);
		assert.match(listSource, /data-post-status-tab="published"/u);
		assert.match(listSource, /data-post-search-input/u);

		// 外观工作室分区标签、吸顶保存栏、实时预览舞台与侧栏头像上传器
		assert.match(appearanceSource, /data-appearance-save-bar/u);
		assert.match(appearanceSource, /data-appearance-tab-btn="optics"/u);
		assert.match(appearanceSource, /data-appearance-tab-btn="hero"/u);
		assert.match(appearanceSource, /data-appearance-live-stage/u);
		assert.match(appearanceSource, /data-avatar-image-uploader="true"/u);

		// 媒体库引用状态分析、目录筛选、三合一复制与大图灯箱
		assert.match(mediaSource, /collectMediaUsageLabels/u);
		assert.match(mediaSource, /闲置未引用/u);
		assert.match(mediaSource, /data-media-filter-root/u);
		assert.match(mediaSource, /复制 URL/u);
		assert.match(mediaSource, /复制 MD/u);
		assert.match(mediaSource, /data-media-lightbox/u);

		// 客户端增强脚本核心能力
		assert.match(studioScriptSource, /showAdminToast/u);
		assert.match(studioScriptSource, /syncLiveStage/u);
	});

	test("文章编辑器保存后留驻当前编辑页，并支持异步无刷新原地保存与提示回显", async () => {
		const [
			postsRouteSource,
			editorSource,
			adminScriptSource,
			studioScriptSource,
		] = await Promise.all([
			readFile("src/admin/routes/posts.ts", "utf8"),
			readFile("src/admin/views/posts/editor.ts", "utf8"),
			readFile("public/admin.js", "utf8"),
			readFile("public/admin-studio.js", "utf8"),
		]);

		assert.match(postsRouteSource, /wantsJsonResponse/u);
		assert.match(postsRouteSource, /getPostEditorNotice/u);
		assert.match(postsRouteSource, /\$\{editUrl\}\?status=created/u);
		assert.match(postsRouteSource, /\$\{editUrl\}\?status=saved/u);
		assert.match(editorSource, /data-editor-notice/u);
		assert.match(editorSource, /data-editor-view-link/u);
		assert.match(
			adminScriptSource,
			/window\.markEditorSaved = markEditorSaved/u,
		);
		assert.match(studioScriptSource, /"X-Requested-With":\s*"fetch"/u);
		assert.match(studioScriptSource, /window\.history\.replaceState/u);
		assert.match(studioScriptSource, /修改已保存 ✓/u);
	});

	test("后台编辑器与文章列表支持匿名模式开关、随机后缀生成及独立筛选标签", async () => {
		const [editorSource, listSource] = await Promise.all([
			readFile("src/admin/views/posts/editor.ts", "utf8"),
			readFile("src/admin/views/posts/list.ts", "utf8"),
		]);

		assert.match(editorSource, /name="isUnlisted"/u);
		assert.match(editorSource, /data-slug-prefix/u);
		assert.match(editorSource, /data-slug-randomize="true"/u);
		assert.match(listSource, /data-post-status-tab="unlisted"/u);
		assert.match(listSource, /buildPostPublicPath/u);
	});
});
