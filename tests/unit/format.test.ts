import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
	estimateArticleReadStats,
	extractPublishedDateFields,
	formatDate,
	formatPublishedSemanticDatetime,
	parsePublishedDateInput,
} from "../../src/lib/format";

describe("文章字数与阅读时长估算", () => {
	test("中英文混排会分别统计字与词", () => {
		const stats = estimateArticleReadStats("你好世界 hello world");

		assert.equal(stats.cjkCharCount, 4);
		assert.equal(stats.latinWordCount, 2);
		assert.equal(stats.estimatedReadingMinutes, 1);
	});

	test("代码块内容不会计入统计", () => {
		const stats = estimateArticleReadStats(
			"正文 one two\n```ts\nshould not count words 中文\n```\n结尾 three",
		);

		assert.equal(stats.cjkCharCount, 4);
		assert.equal(stats.latinWordCount, 3);
		assert.equal(stats.estimatedReadingMinutes, 1);
	});

	test("会按公式估算阅读分钟数", () => {
		const chineseContent = "字".repeat(900);
		const englishContent = Array.from(
			{ length: 200 },
			(_, index) => `word${index}`,
		).join(" ");
		const stats = estimateArticleReadStats(
			`${chineseContent}\n\n${englishContent}`,
		);

		assert.equal(stats.cjkCharCount, 900);
		assert.equal(stats.latinWordCount, 200);
		assert.equal(stats.estimatedReadingMinutes, 4);
	});

	test("空内容至少显示 1 分钟", () => {
		const stats = estimateArticleReadStats("   ");

		assert.equal(stats.cjkCharCount, 0);
		assert.equal(stats.latinWordCount, 0);
		assert.equal(stats.estimatedReadingMinutes, 1);
	});
});

describe("文章发布日期多粒度解析与格式化", () => {
	test("仅填年月（日留空）按整月解析，排序时间锚定在该月东八区月末并格式化为 YYYY年M月", () => {
		const parsed = parsePublishedDateInput({
			year: "2026",
			month: "12",
			day: "",
			time: "14:30",
		});
		assert.ok("data" in parsed);
		assert.equal(parsed.data.publishedDatePrecision, "month");
		assert.equal(parsed.data.publishedAt, "2026-12-31T15:59:59.998Z");

		const dec31Post = parsePublishedDateInput({
			year: "2026",
			month: "12",
			day: "31",
			time: "23:59",
		});
		const jan1Post = parsePublishedDateInput({
			year: "2027",
			month: "1",
			day: "1",
			time: "00:00",
		});
		assert.ok("data" in dec31Post && "data" in jan1Post);
		assert.ok(
			(parsed.data.publishedAt ?? "") > (dec31Post.data.publishedAt ?? ""),
			"整月文章应排在同月所有单日文章最前",
		);
		assert.ok(
			(parsed.data.publishedAt ?? "") < (jan1Post.data.publishedAt ?? ""),
			"整月文章应排在次月文章之后",
		);

		assert.equal(
			formatDate(parsed.data.publishedAt ?? "", "month"),
			"2026年12月",
		);
		assert.equal(
			formatPublishedSemanticDatetime(parsed.data.publishedAt ?? "", "month"),
			"2026-12",
		);
		assert.deepEqual(
			extractPublishedDateFields(parsed.data.publishedAt, "month"),
			{
				year: "2026",
				month: "12",
				day: "",
				time: "",
				precision: "month",
			},
		);
	});

	test("仅填年份（月、日留空）按整年解析，排序时间排在同年份整月与单日文章最前并格式化为 YYYY年", () => {
		const yearOnly = parsePublishedDateInput({
			year: "2026",
			month: "",
			day: "",
		});
		const decMonthOnly = parsePublishedDateInput({
			year: "2026",
			month: "12",
			day: "",
		});
		assert.ok("data" in yearOnly && "data" in decMonthOnly);
		assert.equal(yearOnly.data.publishedDatePrecision, "year");
		assert.equal(yearOnly.data.publishedAt, "2026-12-31T15:59:59.999Z");
		assert.ok(
			(yearOnly.data.publishedAt ?? "") > (decMonthOnly.data.publishedAt ?? ""),
		);

		assert.equal(formatDate(yearOnly.data.publishedAt ?? "", "year"), "2026年");
		assert.equal(
			formatPublishedSemanticDatetime(yearOnly.data.publishedAt ?? "", "year"),
			"2026",
		);
		assert.deepEqual(
			extractPublishedDateFields(yearOnly.data.publishedAt, "year"),
			{
				year: "2026",
				month: "",
				day: "",
				time: "",
				precision: "year",
			},
		);
	});

	test("完整填写年月日与时分按精确日期解析并可无损回填", () => {
		const parsed = parsePublishedDateInput({
			year: "2026",
			month: "3",
			day: "5",
			time: "09:15",
		});
		assert.ok("data" in parsed);
		assert.equal(parsed.data.publishedDatePrecision, "day");
		assert.equal(parsed.data.publishedAt, "2026-03-05T01:15:00.000Z");
		assert.equal(
			formatDate(parsed.data.publishedAt ?? "", "day"),
			"2026年3月5日",
		);
		assert.deepEqual(
			extractPublishedDateFields(parsed.data.publishedAt, "day"),
			{
				year: "2026",
				month: "3",
				day: "5",
				time: "09:15",
				precision: "day",
			},
		);
	});

	test("空输入保持未指定，缺年、缺月填日及非法公历日期会返回明确错误", () => {
		const empty = parsePublishedDateInput({
			year: "",
			month: "",
			day: "",
		});
		assert.ok("data" in empty);
		assert.equal(empty.data.publishedAt, null);
		assert.equal(empty.data.publishedDatePrecision, "day");

		const missingYear = parsePublishedDateInput({
			year: "",
			month: "12",
			day: "",
		});
		assert.ok("error" in missingYear);
		assert.match(missingYear.error, /年份/u);

		const missingMonth = parsePublishedDateInput({
			year: "2026",
			month: "",
			day: "15",
		});
		assert.ok("error" in missingMonth);
		assert.match(missingMonth.error, /月份/u);

		const nonLeapFeb29 = parsePublishedDateInput({
			year: "2026",
			month: "2",
			day: "29",
		});
		assert.ok("error" in nonLeapFeb29);
		assert.match(nonLeapFeb29.error, /不存在/u);

		const leapFeb29 = parsePublishedDateInput({
			year: "2024",
			month: "2",
			day: "29",
		});
		assert.ok("data" in leapFeb29);
		assert.equal(leapFeb29.data.publishedDatePrecision, "day");
	});
});
