import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import vm from "node:vm";

describe("前端本地时间渲染保护", () => {
	test("基础布局会注入本地时间脚本", async () => {
		const baseLayoutSource = await readFile("src/layouts/Base.astro", "utf8");

		assert.match(baseLayoutSource, /local-time\.js/u);
	});

	test("文章卡片与详情页时间标签会标记为浏览器本地时间渲染", async () => {
		const [postCardSource, postLayoutSource] = await Promise.all([
			readFile("src/components/PostCard.astro", "utf8"),
			readFile("src/layouts/Post.astro", "utf8"),
		]);

		assert.match(postCardSource, /data-local-time="date"/u);
		assert.match(postCardSource, /local-time-pending/u);
		assert.match(postLayoutSource, /data-local-time="date"/u);
		assert.match(postLayoutSource, /local-time-pending/u);
	});

	test("首页最近更新时间会标记为本地时间渲染", async () => {
		const homePageSource = await readFile("src/pages/index.astro", "utf8");

		assert.match(homePageSource, /latestUpdateAt/u);
		assert.match(homePageSource, /data-local-time="date"/u);
	});

	test("搜索结果日期使用浏览器默认本地化格式，并支持整月与整年精度", async () => {
		const searchScriptSource = await readFile(
			"public/pagefind-search.js",
			"utf8",
		);

		assert.match(searchScriptSource, /toLocaleDateString\(\)/u);
		assert.doesNotMatch(searchScriptSource, /toLocaleDateString\("zh-CN"\)/u);
		assert.match(searchScriptSource, /publishedDatePrecision/u);
	});

	test("local-time.js 对整月与整年时间保持对应粒度且不生成伪造具体时分悬停提示", async () => {
		const scriptSource = await readFile("public/local-time.js", "utf8");

		class FakeHTMLElement {
			dataset: Record<string, string> = {};
			textContent = "";
			title = "";
			private attrs = new Map<string, string>();
			classList = {
				classes: new Set<string>(["local-time-pending"]),
				remove: (name: string) => {
					this.classList.classes.delete(name);
				},
			};

			constructor(attrs: Record<string, string>) {
				for (const [key, value] of Object.entries(attrs)) {
					this.attrs.set(key, value);
					if (key === "data-date-precision") {
						this.dataset.datePrecision = value;
					}
				}
			}

			getAttribute(name: string) {
				return this.attrs.get(name) ?? null;
			}

			matches(selector: string) {
				return (
					selector === "[data-local-time]" && this.attrs.has("data-local-time")
				);
			}
		}

		class FakeHTMLTimeElement extends FakeHTMLElement {
			get dateTime() {
				return this.getAttribute("datetime") ?? "";
			}
		}

		class FakeHTMLBodyElement extends FakeHTMLElement {}

		const monthEl = new FakeHTMLTimeElement({
			datetime: "2026-12",
			"data-local-time": "date",
			"data-date-precision": "month",
		});
		const yearEl = new FakeHTMLTimeElement({
			datetime: "2026",
			"data-local-time": "date",
			"data-date-precision": "year",
		});
		const dayEl = new FakeHTMLTimeElement({
			datetime: "2026-12-25T08:30:00.000Z",
			"data-local-time": "date",
		});

		const zhDateTimeFormat = class extends Intl.DateTimeFormat {
			constructor(
				_locales?: string | string[],
				options?: Intl.DateTimeFormatOptions,
			) {
				super("zh-CN", options);
			}
		};

		const context = vm.createContext({
			Intl: {
				...Intl,
				DateTimeFormat: zhDateTimeFormat,
			},
			Date,
			HTMLElement: FakeHTMLElement,
			HTMLTimeElement: FakeHTMLTimeElement,
			HTMLBodyElement: FakeHTMLBodyElement,
			MutationObserver: class {
				observe() {}
			},
			document: {
				readyState: "complete",
				body: new FakeHTMLBodyElement({}),
				querySelectorAll: (selector: string) =>
					selector === "[data-local-time]" ? [monthEl, yearEl, dayEl] : [],
				addEventListener: () => {},
			},
		});

		vm.runInContext(scriptSource, context);

		assert.equal(monthEl.textContent, "2026年12月");
		assert.equal(monthEl.title, "");
		assert.equal(monthEl.dataset.localTimeApplied, "true");

		assert.equal(yearEl.textContent, "2026年");
		assert.equal(yearEl.title, "");
		assert.equal(yearEl.dataset.localTimeApplied, "true");

		assert.match(dayEl.textContent, /2026年12月25日/u);
		assert.notEqual(dayEl.title, "");
	});
});
