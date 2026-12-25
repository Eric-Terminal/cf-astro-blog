(function () {
	const TARGET_SELECTOR = "[data-local-time]";
	const STYLE_OPTIONS = {
		date: {
			year: "numeric",
			month: "long",
			day: "numeric",
		},
		month: {
			year: "numeric",
			month: "long",
			timeZone: "UTC",
		},
		year: {
			year: "numeric",
			timeZone: "UTC",
		},
		datetime: {
			year: "numeric",
			month: "numeric",
			day: "numeric",
			hour: "2-digit",
			minute: "2-digit",
		},
		time: {
			hour: "2-digit",
			minute: "2-digit",
		},
	};

	const buildUtcCalendarDate = (year, monthIndex = 0, day = 1) => {
		const date = new Date(0);
		date.setUTCFullYear(year, monthIndex, day);
		date.setUTCHours(0, 0, 0, 0);
		return date;
	};

	const parseSourceWithPrecision = (value, explicitPrecision) => {
		const normalized = String(value ?? "").trim();
		if (!normalized) {
			return null;
		}

		if (/^\d{4}$/u.test(normalized)) {
			return {
				date: buildUtcCalendarDate(Number(normalized), 0, 1),
				precision: "year",
			};
		}

		const yearMonthMatch = normalized.match(/^(\d{4})-(\d{2})$/u);
		if (yearMonthMatch) {
			return {
				date: buildUtcCalendarDate(
					Number(yearMonthMatch[1]),
					Number(yearMonthMatch[2]) - 1,
					1,
				),
				precision: "month",
			};
		}

		const parsed = new Date(normalized);
		if (Number.isNaN(parsed.getTime())) {
			return null;
		}

		if (explicitPrecision === "year" || explicitPrecision === "month") {
			const shanghaiParts = new Intl.DateTimeFormat("en-CA", {
				timeZone: "Asia/Shanghai",
				year: "numeric",
				month: "2-digit",
			}).formatToParts(parsed);
			const year = Number(
				shanghaiParts.find((part) => part.type === "year")?.value,
			);
			const month = Number(
				shanghaiParts.find((part) => part.type === "month")?.value,
			);
			if (Number.isInteger(year) && Number.isInteger(month)) {
				return {
					date: buildUtcCalendarDate(
						year,
						explicitPrecision === "year" ? 0 : month - 1,
						1,
					),
					precision: explicitPrecision,
				};
			}
		}

		return {
			date: parsed,
			precision: "day",
		};
	};

	const resolveDatetimeSource = (element) => {
		if (!(element instanceof HTMLElement)) {
			return "";
		}

		if (element instanceof HTMLTimeElement && element.dateTime) {
			return element.dateTime;
		}

		return element.getAttribute("datetime") || element.dataset.datetime || "";
	};

	const resolveDisplayStyle = (element, precision) => {
		if (precision === "year" || precision === "month") {
			return precision;
		}

		const style = String(element.getAttribute("data-local-time") || "date")
			.trim()
			.toLowerCase();
		if (style in STYLE_OPTIONS) {
			return style;
		}

		return "date";
	};

	const formatLocalDate = (date, style) => {
		const options = STYLE_OPTIONS[style] || STYLE_OPTIONS.date;
		return new Intl.DateTimeFormat(undefined, options).format(date);
	};

	const localizeElement = (element) => {
		if (!(element instanceof HTMLElement)) {
			return;
		}

		const source = resolveDatetimeSource(element);
		const explicitPrecision = String(element.dataset.datePrecision || "")
			.trim()
			.toLowerCase();
		const resolved = parseSourceWithPrecision(source, explicitPrecision);
		if (!resolved) {
			element.classList.remove("local-time-pending");
			return;
		}

		const displayStyle = resolveDisplayStyle(element, resolved.precision);
		element.textContent = formatLocalDate(resolved.date, displayStyle);

		if (!element.title && resolved.precision === "day") {
			element.title = formatLocalDate(resolved.date, "datetime");
		}

		element.classList.remove("local-time-pending");
		element.dataset.localTimeApplied = "true";
	};

	const localizeAll = (root = document) => {
		const targets = root.querySelectorAll(TARGET_SELECTOR);
		for (const target of targets) {
			localizeElement(target);
		}
	};

	const setupMutationObserver = () => {
		if (!(document.body instanceof HTMLBodyElement)) {
			return;
		}

		const observer = new MutationObserver((records) => {
			for (const record of records) {
				for (const node of record.addedNodes) {
					if (!(node instanceof HTMLElement)) {
						continue;
					}

					if (node.matches(TARGET_SELECTOR)) {
						localizeElement(node);
					}
					localizeAll(node);
				}
			}
		});

		observer.observe(document.body, {
			childList: true,
			subtree: true,
		});
	};

	const init = () => {
		localizeAll(document);
		setupMutationObserver();
	};

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", init, { once: true });
	} else {
		init();
	}

	document.addEventListener("astro:page-load", () => {
		localizeAll(document);
	});
})();
