export const PUBLISHED_DATE_PRECISIONS = ["year", "month", "day"] as const;
export type PublishedDatePrecision = (typeof PUBLISHED_DATE_PRECISIONS)[number];

const SITE_TIME_ZONE = "Asia/Shanghai";
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

const zhDateFormatter = new Intl.DateTimeFormat("zh-CN", {
	timeZone: SITE_TIME_ZONE,
	year: "numeric",
	month: "long",
	day: "numeric",
});

const shanghaiPartsFormatter = new Intl.DateTimeFormat("en-CA", {
	timeZone: SITE_TIME_ZONE,
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
});

const CJK_CHAR_PATTERN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/gu;
const LATIN_WORD_PATTERN = /[a-zA-Z0-9]+(?:['’-][a-zA-Z0-9]+)*/gu;

function extractReadableText(markdown: string): string {
	return markdown
		.replaceAll(/```[\s\S]*?```/g, " ")
		.replaceAll(/~~~[\s\S]*?~~~/g, " ")
		.replaceAll(/`[^`\n]*`/g, " ")
		.replaceAll(/!\[[^\]]*]\([^)]+\)/g, " ")
		.replaceAll(/\[([^\]]+)\]\([^)]+\)/g, "$1")
		.replaceAll(/<[^>]+>/g, " ")
		.replaceAll(/(^|\n)\s{0,3}(#{1,6}|>|[*+-]|\d+\.)\s+/g, "$1")
		.replaceAll(/[*_~]/g, " ")
		.replaceAll(/&[a-zA-Z0-9#]+;/g, " ")
		.replaceAll(/\s+/g, " ")
		.trim();
}

export interface ArticleReadStats {
	cjkCharCount: number;
	latinWordCount: number;
	estimatedReadingMinutes: number;
}

export function estimateArticleReadStats(markdown: string): ArticleReadStats {
	const readableText = extractReadableText(markdown);
	const cjkCharCount = readableText.match(CJK_CHAR_PATTERN)?.length ?? 0;
	const latinWordCount = readableText.match(LATIN_WORD_PATTERN)?.length ?? 0;
	const estimatedReadingMinutes = Math.max(
		1,
		Math.ceil(cjkCharCount / 300 + latinWordCount / 200),
	);

	return {
		cjkCharCount,
		latinWordCount,
		estimatedReadingMinutes,
	};
}

export function normalizePublishedDatePrecision(
	value?: string | null,
): PublishedDatePrecision {
	const normalized = String(value ?? "")
		.trim()
		.toLowerCase();
	if (normalized === "year" || normalized === "month") {
		return normalized;
	}
	return "day";
}

export function isLeapYear(year: number): boolean {
	return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, month: number): number {
	switch (month) {
		case 2:
			return isLeapYear(year) ? 29 : 28;
		case 4:
		case 6:
		case 9:
		case 11:
			return 30;
		default:
			return 31;
	}
}

/**
 * 以东八区日历时间构造对应的 UTC Date，避免 0-99 年被 JS Date 自动加上 1900 偏移。
 */
function buildShanghaiDateAsUtc(
	year: number,
	month: number,
	day: number,
	hour: number,
	minute: number,
	second: number,
	millisecond: number,
): Date {
	const utcWall = new Date(0);
	utcWall.setUTCFullYear(year, month - 1, day);
	utcWall.setUTCHours(hour, minute, second, millisecond);
	return new Date(utcWall.getTime() - SHANGHAI_OFFSET_MS);
}

interface ShanghaiCalendarParts {
	year: number;
	month: number;
	day: number;
	hour: string;
	minute: string;
}

function getShanghaiCalendarParts(
	dateInput: string | Date,
): ShanghaiCalendarParts | null {
	const value = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
	if (Number.isNaN(value.getTime())) {
		return null;
	}

	const parts = shanghaiPartsFormatter.formatToParts(value);
	const year = Number(parts.find((part) => part.type === "year")?.value);
	const month = Number(parts.find((part) => part.type === "month")?.value);
	const day = Number(parts.find((part) => part.type === "day")?.value);
	const hour =
		parts.find((part) => part.type === "hour")?.value.padStart(2, "0") ?? "00";
	const minute =
		parts.find((part) => part.type === "minute")?.value.padStart(2, "0") ??
		"00";

	if (
		!Number.isInteger(year) ||
		!Number.isInteger(month) ||
		!Number.isInteger(day)
	) {
		return null;
	}

	return { year, month, day, hour, minute };
}

export interface ExtractedPublishedDateFields {
	year: string;
	month: string;
	day: string;
	time: string;
	precision: PublishedDatePrecision;
}

/**
 * 将存储的发布时间拆解为后台编辑器的年/月/日/时分独立输入值。
 * 整月或整年模式下保持未填写的“日”（及“月”）为空字符串，确保再次编辑时维持原粒度。
 */
export function extractPublishedDateFields(
	publishedAt?: string | null,
	precision?: string | null,
): ExtractedPublishedDateFields {
	const normalizedPrecision = normalizePublishedDatePrecision(precision);
	if (!publishedAt) {
		return {
			year: "",
			month: "",
			day: "",
			time: "",
			precision: normalizedPrecision,
		};
	}

	const parts = getShanghaiCalendarParts(publishedAt);
	if (!parts) {
		return {
			year: "",
			month: "",
			day: "",
			time: "",
			precision: normalizedPrecision,
		};
	}

	if (normalizedPrecision === "year") {
		return {
			year: String(parts.year),
			month: "",
			day: "",
			time: "",
			precision: "year",
		};
	}

	if (normalizedPrecision === "month") {
		return {
			year: String(parts.year),
			month: String(parts.month),
			day: "",
			time: "",
			precision: "month",
		};
	}

	return {
		year: String(parts.year),
		month: String(parts.month),
		day: String(parts.day),
		time: `${parts.hour}:${parts.minute}`,
		precision: "day",
	};
}

export interface PublishedDateFormInput {
	year?: unknown;
	month?: unknown;
	day?: unknown;
	time?: unknown;
	legacyPublishedAt?: unknown;
}

export type ParsedPublishedDateResult =
	| {
			data: {
				publishedAt: string | null;
				publishedDatePrecision: PublishedDatePrecision;
			};
	  }
	| { error: string };

/**
 * 解析后台编辑器提交的独立年/月/日/时间（或兼容旧版单字段 publishedAt）。
 * 整月文章锚定在当月东八区月末（.998），整年文章锚定在当年东八区年末（.999），
 * 使列表与归档按时间倒序排列时自动固定在该月或该年最前。
 */
export function parsePublishedDateInput(
	input: PublishedDateFormInput,
): ParsedPublishedDateResult {
	const yearRaw = String(input.year ?? "").trim();
	const monthRaw = String(input.month ?? "").trim();
	const dayRaw = String(input.day ?? "").trim();
	const timeRaw = String(input.time ?? "").trim();
	const legacyRaw = String(input.legacyPublishedAt ?? "").trim();

	if (!yearRaw && !monthRaw && !dayRaw) {
		if (!legacyRaw) {
			return {
				data: {
					publishedAt: null,
					publishedDatePrecision: "day",
				},
			};
		}

		// 兼容单字段传入纯年份（如 "2026"）或年月（如 "2026-12"）
		if (/^\d{4}$/u.test(legacyRaw)) {
			return parsePublishedDateInput({ year: legacyRaw });
		}
		const yearMonthMatch = legacyRaw.match(/^(\d{4})-(\d{1,2})$/u);
		if (yearMonthMatch) {
			return parsePublishedDateInput({
				year: yearMonthMatch[1],
				month: yearMonthMatch[2],
			});
		}

		const parsedLegacy = new Date(legacyRaw);
		if (Number.isNaN(parsedLegacy.getTime())) {
			return { error: "发布日期格式不合法" };
		}
		return {
			data: {
				publishedAt: parsedLegacy.toISOString(),
				publishedDatePrecision: "day",
			},
		};
	}

	if (!yearRaw) {
		return { error: "请填写发布年份" };
	}

	if (!/^\d{1,4}$/u.test(yearRaw)) {
		return { error: "发布年份需填写 1-9999 的整数" };
	}
	const year = Number(yearRaw);
	if (!Number.isInteger(year) || year < 1 || year > 9999) {
		return { error: "发布年份需填写 1-9999 的整数" };
	}

	if (!monthRaw) {
		if (dayRaw) {
			return { error: "填写具体日期时请同时填写月份" };
		}

		return {
			data: {
				publishedAt: buildShanghaiDateAsUtc(
					year,
					12,
					31,
					23,
					59,
					59,
					999,
				).toISOString(),
				publishedDatePrecision: "year",
			},
		};
	}

	if (!/^\d{1,2}$/u.test(monthRaw)) {
		return { error: "发布月份需填写 1-12 的整数" };
	}
	const month = Number(monthRaw);
	if (!Number.isInteger(month) || month < 1 || month > 12) {
		return { error: "发布月份需填写 1-12 的整数" };
	}

	const maxDay = getDaysInMonth(year, month);

	if (!dayRaw) {
		return {
			data: {
				publishedAt: buildShanghaiDateAsUtc(
					year,
					month,
					maxDay,
					23,
					59,
					59,
					998,
				).toISOString(),
				publishedDatePrecision: "month",
			},
		};
	}

	if (!/^\d{1,2}$/u.test(dayRaw)) {
		return { error: "发布日期格式不合法" };
	}
	const day = Number(dayRaw);
	if (!Number.isInteger(day) || day < 1 || day > maxDay) {
		return { error: "发布日期不存在，请检查所填月份与日期" };
	}

	let hour = 0;
	let minute = 0;
	let second = 0;
	if (timeRaw) {
		const timeMatch = timeRaw.match(
			/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/u,
		);
		if (!timeMatch) {
			return { error: "发布时间（时:分）格式不合法" };
		}
		hour = Number(timeMatch[1]);
		minute = Number(timeMatch[2]);
		second = timeMatch[3] ? Number(timeMatch[3]) : 0;
	}

	return {
		data: {
			publishedAt: buildShanghaiDateAsUtc(
				year,
				month,
				day,
				hour,
				minute,
				second,
				0,
			).toISOString(),
			publishedDatePrecision: "day",
		},
	};
}

export function formatDate(
	date: string | Date,
	precision?: PublishedDatePrecision | string | null,
): string {
	const normalizedPrecision = normalizePublishedDatePrecision(precision);
	if (normalizedPrecision === "year" || normalizedPrecision === "month") {
		const parts = getShanghaiCalendarParts(date);
		if (!parts) {
			return "";
		}
		return normalizedPrecision === "year"
			? `${parts.year}年`
			: `${parts.year}年${parts.month}月`;
	}

	const value = typeof date === "string" ? new Date(date) : date;
	if (Number.isNaN(value.getTime())) {
		return "";
	}

	return zhDateFormatter.format(value);
}

/**
 * 生成写入 HTML <time datetime="..."> 的标准属性值（YYYY、YYYY-MM 或完整 ISO 字符串）。
 */
export function formatPublishedSemanticDatetime(
	publishedAt: string,
	precision?: PublishedDatePrecision | string | null,
): string {
	const normalizedPrecision = normalizePublishedDatePrecision(precision);
	if (normalizedPrecision === "day") {
		return publishedAt;
	}

	const parts = getShanghaiCalendarParts(publishedAt);
	if (!parts) {
		return publishedAt;
	}

	const yearText = String(parts.year).padStart(4, "0");
	if (normalizedPrecision === "year") {
		return yearText;
	}
	const monthText = String(parts.month).padStart(2, "0");
	return `${yearText}-${monthText}`;
}

export function resolveLocalTimeStyle(
	precision?: PublishedDatePrecision | string | null,
): "date" | "month" | "year" {
	const normalizedPrecision = normalizePublishedDatePrecision(precision);
	if (normalizedPrecision === "year") {
		return "year";
	}
	if (normalizedPrecision === "month") {
		return "month";
	}
	return "date";
}
