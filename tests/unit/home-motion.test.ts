import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import vm from "node:vm";

describe("首页灵动交互与编辑级首屏保护", () => {
	test("基础布局会加载首页交互脚本", async () => {
		const baseLayoutSource = await readFile("src/layouts/Base.astro", "utf8");

		assert.match(baseLayoutSource, /home-motion\.js/u);
		assert.match(baseLayoutSource, /site-shell-has-background-image/u);
	});

	test("首页首屏采用非对称双舱 Bento 舞台，完整保留主图视窗、右侧立绘名片、动态索引与棱镜追光边框", async () => {
		const [homePageSource, globalStyleSource] = await Promise.all([
			readFile("src/pages/index.astro", "utf8"),
			readFile("src/styles/global.css", "utf8"),
		]);

		assert.match(homePageSource, /home-bento-stage/u);
		assert.match(homePageSource, /hero-masthead-deck/u);
		assert.match(homePageSource, /masthead-spotlight-bar/u);
		assert.match(homePageSource, /data-hero-depth/u);
		assert.match(homePageSource, /data-tilt-card/u);
		assert.match(homePageSource, /hero-signal-card/u);
		assert.match(homePageSource, /homepageAppearance\.heroMainImagePath &&/u);
		assert.match(homePageSource, /homepageAppearance\.heroSignalImagePath &&/u);
		assert.match(homePageSource, /homepageAppearance\.heroSignalHeading/u);
		assert.match(homePageSource, /homepageAppearance\.heroSignalCopy/u);
		assert.match(homePageSource, /heroActions\.map/u);
		assert.match(homePageSource, /hero-dispatch/u);
		assert.match(homePageSource, /repeat\(2,\s*minmax\(0,\s*1fr\)\)/u);
		assert.ok(!homePageSource.includes("hero-atmosphere"));
		assert.ok(!homePageSource.includes("图片预留位"));
		assert.match(globalStyleSource, /\[data-tilt-card\]\.glass-panel::before/u);
		assert.match(globalStyleSource, /mask-composite:\s*exclude/u);
	});

	test("首页会单独渲染置顶文章板块并将最近更新与置顶分离", async () => {
		const homePageSource = await readFile("src/pages/index.astro", "utf8");

		assert.match(homePageSource, /置顶文章/u);
		assert.match(homePageSource, /eq\(blogPosts\.isPinned, true\)/u);
		assert.match(homePageSource, /eq\(blogPosts\.isPinned, false\)/u);
		assert.match(homePageSource, /recentSectionSubheading/u);
	});

	test("首页仅在存在置顶文章时渲染置顶栏目", async () => {
		const homePageSource = await readFile("src/pages/index.astro", "utf8");

		assert.match(homePageSource, /pinnedPosts\.length > 0 &&/u);
	});

	test("首页交互脚本会在切页后重新初始化并驱动 3D 倾斜与光学反光变量", async () => {
		const homeMotionSource = await readFile("public/home-motion.js", "utf8");

		assert.match(homeMotionSource, /astro:page-load/u);
		assert.match(homeMotionSource, /astro:before-swap/u);
		assert.match(homeMotionSource, /--hero-pointer-x/u);
		assert.match(homeMotionSource, /--tilt-rotate-x/u);
		assert.match(homeMotionSource, /--tilt-spot-x/u);
		assert.match(homeMotionSource, /pointermove/u);
		assert.match(homeMotionSource, /mousemove/u);
		assert.match(homeMotionSource, /any-pointer:\s*fine/u);
	});

	test("首页首屏简介支持保留换行展示", async () => {
		const homePageSource = await readFile("src/pages/index.astro", "utf8");

		assert.match(homePageSource, /\.home-hero-copy \.page-intro/u);
		assert.match(homePageSource, /white-space:\s*pre-line/u);
	});

	test("首页文章网格采用阅读序分组双列瀑布流，消除单侧有封面卡片拉伸同行留白并在窄屏自动回退", async () => {
		const [homePageSource, homeMotionSource] = await Promise.all([
			readFile("src/pages/index.astro", "utf8"),
			readFile("public/home-motion.js", "utf8"),
		]);

		assert.match(homePageSource, /align-items:\s*start/u);
		assert.match(homePageSource, /\.home-grid\[data-masonry-ready="true"\]/u);
		assert.match(homeMotionSource, /planReadingGroup/u);
		assert.match(homeMotionSource, /attachMasonryGrid/u);

		class MockHTMLElement {
			style: Record<string, string> = {};
			dataset: Record<string, string> = {};
			children: MockHTMLElement[] = [];
			clientWidth = 0;
			offsetHeight = 0;
			private classes: Set<string>;

			constructor(classes: string[], offsetHeight = 0, clientWidth = 0) {
				this.classes = new Set(classes);
				this.offsetHeight = offsetHeight;
				this.clientWidth = clientWidth;
			}

			classList = {
				contains: (cls: string) => this.classes.has(cls),
			};

			addEventListener() {}
			removeEventListener() {}
		}

		let isSingleColumn = false;
		const mediaListeners: Array<() => void> = [];
		const mockGrid = new MockHTMLElement(["home-grid"], 0, 1080);
		// 模拟线上真实情况：04 无封面(200)、05 有独立封面(435)、06 无封面(200)、07 无封面(162)、08 无封面(225)
		const card04 = new MockHTMLElement(["post-card", "post-card-regular"], 200);
		const card05 = new MockHTMLElement(["post-card", "post-card-regular"], 435);
		const card06 = new MockHTMLElement(["post-card", "post-card-regular"], 200);
		const card07 = new MockHTMLElement(["post-card", "post-card-regular"], 162);
		const card08 = new MockHTMLElement(["post-card", "post-card-regular"], 225);
		mockGrid.children = [card04, card05, card06, card07, card08];

		// 同时验证置顶区含跨双列特写卡 + 常规双列卡的混排
		const pinnedGrid = new MockHTMLElement(
			["home-grid", "home-grid-pinned"],
			0,
			1080,
		);
		const featuredCard = new MockHTMLElement(
			["post-card", "post-card-featured"],
			310,
		);
		const pinnedReg1 = new MockHTMLElement(
			["post-card", "post-card-regular"],
			190,
		);
		const pinnedReg2 = new MockHTMLElement(
			["post-card", "post-card-regular"],
			210,
		);
		pinnedGrid.children = [featuredCard, pinnedReg1, pinnedReg2];

		const mockWindow = {
			HTMLElement: MockHTMLElement,
			matchMedia: (query: string) => ({
				get matches() {
					if (query.includes("max-width: 960px")) {
						return isSingleColumn;
					}
					if (query.includes("prefers-reduced-motion")) {
						return true;
					}
					return false;
				},
				addEventListener: (_type: string, fn: () => void) => {
					if (query.includes("max-width: 960px")) {
						mediaListeners.push(fn);
					}
				},
				removeEventListener: () => {},
			}),
			getComputedStyle: () => ({ columnGap: "20px", rowGap: "20px" }),
			requestAnimationFrame: (cb: () => void) => {
				cb();
				return 1;
			},
			cancelAnimationFrame: () => {},
			addEventListener: () => {},
			removeEventListener: () => {},
		};

		const mockDocument = {
			readyState: "complete",
			fonts: { ready: Promise.resolve() },
			querySelector: () => null,
			querySelectorAll: (selector: string) =>
				selector === ".home-grid" ? [pinnedGrid, mockGrid] : [],
			addEventListener: () => {},
		};

		vm.runInNewContext(homeMotionSource, {
			window: mockWindow,
			document: mockDocument,
			HTMLElement: MockHTMLElement,
		});

		// 列宽 = (1080 - 20) / 2 = 530px，右列起点 = 550px
		assert.equal(mockGrid.dataset.masonryReady, "true");
		assert.equal(card04.style.width, "530px");
		assert.equal(card04.style.left, "0px");
		assert.equal(card04.style.top, "0px");

		assert.equal(card05.style.left, "550px");
		assert.equal(card05.style.top, "0px");

		// 06 应自动补在左列 04 正下方（200 + 20 = 220px），与右列 05（435px）近乎齐底
		assert.equal(card06.style.left, "0px");
		assert.equal(card06.style.top, "220px");

		// 齐底收组后，下一排保持从左到右：07 在左列（420 + 20 = 440px），08 在右列（435 + 20 = 455px）
		assert.equal(card07.style.left, "0px");
		assert.equal(card07.style.top, "440px");
		assert.equal(card08.style.left, "550px");
		assert.equal(card08.style.top, "455px");
		assert.equal(mockGrid.style.height, "680px");

		// 特写卡横跨全宽 1080px，后续常规卡从 310 + 20 = 330px 处双列排布
		assert.equal(featuredCard.style.width, "1080px");
		assert.equal(featuredCard.style.left, "0px");
		assert.equal(featuredCard.style.top, "0px");
		assert.equal(pinnedReg1.style.left, "0px");
		assert.equal(pinnedReg1.style.top, "330px");
		assert.equal(pinnedReg2.style.left, "550px");
		assert.equal(pinnedReg2.style.top, "330px");

		// 切换到 <= 960px 窄屏时清除瀑布流定位，交回原生单列流
		isSingleColumn = true;
		for (const listener of mediaListeners) {
			listener();
		}
		assert.equal(mockGrid.dataset.masonryReady, undefined);
		assert.equal(mockGrid.style.height, "");
		assert.equal(card04.style.left, "");
		assert.equal(card06.style.top, "");
	});
});
