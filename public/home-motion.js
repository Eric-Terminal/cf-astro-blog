(function () {
	const HERO_SELECTOR = "[data-hero-depth]";
	const TILT_SELECTOR = "[data-tilt-card]";
	const MASONRY_GRID_SELECTOR = ".home-grid";
	const MASONRY_SINGLE_COLUMN_QUERY = "(max-width: 960px)";
	const FINE_POINTER_QUERY = "(any-hover: hover) and (any-pointer: fine)";
	const HERO_SMOOTHING = 0.14;
	const TILT_SMOOTHING = 0.16;
	const MOTION_EPSILON = 0.001;
	let disposeHomeMotion = () => {};

	const prefersReducedMotion = () =>
		window.matchMedia("(prefers-reduced-motion: reduce)").matches;

	const prefersFinePointer = () => window.matchMedia(FINE_POINTER_QUERY).matches;

	const isFinePointerEvent = (event) => {
		if (
			typeof PointerEvent !== "undefined" &&
			event instanceof PointerEvent &&
			event.pointerType
		) {
			return event.pointerType === "mouse" || event.pointerType === "pen";
		}

		return prefersFinePointer();
	};

	const stepValue = (current, target, factor) => {
		const next = current + (target - current) * factor;
		return Math.abs(target - next) <= MOTION_EPSILON ? target : next;
	};

	const resetHeroState = (hero) => {
		hero.style.setProperty("--hero-pointer-x", "0");
		hero.style.setProperty("--hero-pointer-y", "0");
		hero.style.setProperty("--hero-scroll-shift", "0px");
	};

	const attachHeroDepth = (hero, disposers) => {
		let frame = 0;
		let currentPointerX = 0;
		let currentPointerY = 0;
		let currentScrollShift = 0;
		let targetPointerX = 0;
		let targetPointerY = 0;
		let targetScrollShift = 0;

		const render = () => {
			currentPointerX = stepValue(
				currentPointerX,
				targetPointerX,
				HERO_SMOOTHING,
			);
			currentPointerY = stepValue(
				currentPointerY,
				targetPointerY,
				HERO_SMOOTHING,
			);
			currentScrollShift = stepValue(
				currentScrollShift,
				targetScrollShift,
				HERO_SMOOTHING,
			);

			hero.style.setProperty("--hero-pointer-x", currentPointerX.toFixed(3));
			hero.style.setProperty("--hero-pointer-y", currentPointerY.toFixed(3));
			hero.style.setProperty(
				"--hero-scroll-shift",
				`${currentScrollShift.toFixed(1)}px`,
			);

			if (
				currentPointerX !== targetPointerX ||
				currentPointerY !== targetPointerY ||
				currentScrollShift !== targetScrollShift
			) {
				frame = window.requestAnimationFrame(render);
				return;
			}

			frame = 0;
		};

		const requestRender = () => {
			if (frame) {
				return;
			}

			frame = window.requestAnimationFrame(render);
		};

		const updateScrollShift = () => {
			targetScrollShift = Math.min(140, Math.max(0, window.scrollY));
			requestRender();
		};

		const handlePointerMove = (event) => {
			if (!isFinePointerEvent(event)) {
				return;
			}

			const rect = hero.getBoundingClientRect();
			if (!rect.width || !rect.height) {
				return;
			}

			const nextX = (event.clientX - rect.left) / rect.width - 0.5;
			const nextY = (event.clientY - rect.top) / rect.height - 0.5;

			targetPointerX = nextX * 1.1;
			targetPointerY = nextY * 1.0;
			requestRender();
		};

		const handlePointerLeave = () => {
			targetPointerX = 0;
			targetPointerY = 0;
			requestRender();
		};

		resetHeroState(hero);
		updateScrollShift();
		hero.addEventListener("pointermove", handlePointerMove);
		hero.addEventListener("pointerleave", handlePointerLeave);
		hero.addEventListener("mousemove", handlePointerMove);
		hero.addEventListener("mouseleave", handlePointerLeave);
		window.addEventListener("scroll", updateScrollShift, { passive: true });
		window.addEventListener("resize", updateScrollShift, { passive: true });
		requestRender();

		disposers.push(() => {
			if (frame) {
				window.cancelAnimationFrame(frame);
			}

			hero.removeEventListener("pointermove", handlePointerMove);
			hero.removeEventListener("pointerleave", handlePointerLeave);
			hero.removeEventListener("mousemove", handlePointerMove);
			hero.removeEventListener("mouseleave", handlePointerLeave);
			window.removeEventListener("scroll", updateScrollShift);
			window.removeEventListener("resize", updateScrollShift);
			resetHeroState(hero);
		});
	};

	const resetTiltState = (card) => {
		card.style.setProperty("--tilt-rotate-x", "0deg");
		card.style.setProperty("--tilt-rotate-y", "0deg");
		card.style.setProperty("--tilt-shift-x", "0");
		card.style.setProperty("--tilt-shift-y", "0");
		card.style.setProperty("--tilt-spot-x", "24%");
		card.style.setProperty("--tilt-spot-y", "0%");
	};

	// 阻尼 3D 透视微倾 + 光学反光焦点追踪
	const attachTiltCard = (card, disposers) => {
		let frame = 0;
		const tiltScale = Math.min(
			1,
			Math.max(0.15, Number.parseFloat(card.dataset.tiltScale || "0.65") || 0.65),
		);
		const shiftScale = Math.min(
			1.4,
			Math.max(
				0.2,
				Number.parseFloat(card.dataset.tiltShiftScale || "0.85") || 0.85,
			),
		);
		let currentRotateX = 0;
		let currentRotateY = 0;
		let currentShiftX = 0;
		let currentShiftY = 0;
		let currentSpotX = 24;
		let currentSpotY = 0;
		let targetRotateX = 0;
		let targetRotateY = 0;
		let targetShiftX = 0;
		let targetShiftY = 0;
		let targetSpotX = 24;
		let targetSpotY = 0;

		const render = () => {
			currentRotateX = stepValue(
				currentRotateX,
				targetRotateX,
				TILT_SMOOTHING,
			);
			currentRotateY = stepValue(
				currentRotateY,
				targetRotateY,
				TILT_SMOOTHING,
			);
			currentShiftX = stepValue(currentShiftX, targetShiftX, TILT_SMOOTHING);
			currentShiftY = stepValue(currentShiftY, targetShiftY, TILT_SMOOTHING);
			currentSpotX = stepValue(currentSpotX, targetSpotX, TILT_SMOOTHING);
			currentSpotY = stepValue(currentSpotY, targetSpotY, TILT_SMOOTHING);

			card.style.setProperty("--tilt-rotate-x", `${currentRotateX.toFixed(2)}deg`);
			card.style.setProperty("--tilt-rotate-y", `${currentRotateY.toFixed(2)}deg`);
			card.style.setProperty("--tilt-shift-x", currentShiftX.toFixed(3));
			card.style.setProperty("--tilt-shift-y", currentShiftY.toFixed(3));
			card.style.setProperty("--tilt-spot-x", `${currentSpotX.toFixed(1)}%`);
			card.style.setProperty("--tilt-spot-y", `${currentSpotY.toFixed(1)}%`);

			if (
				currentRotateX !== targetRotateX ||
				currentRotateY !== targetRotateY ||
				currentShiftX !== targetShiftX ||
				currentShiftY !== targetShiftY ||
				currentSpotX !== targetSpotX ||
				currentSpotY !== targetSpotY
			) {
				frame = window.requestAnimationFrame(render);
				return;
			}

			frame = 0;
		};

		const requestRender = () => {
			if (frame) {
				return;
			}

			frame = window.requestAnimationFrame(render);
		};

		const handlePointerMove = (event) => {
			if (!isFinePointerEvent(event)) {
				return;
			}

			const rect = card.getBoundingClientRect();
			if (!rect.width || !rect.height) {
				return;
			}

			const ratioX = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
			const ratioY = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
			const normalizedX = (ratioX - 0.5) * 2;
			const normalizedY = (ratioY - 0.5) * 2;

			targetRotateY = normalizedX * 4.2 * tiltScale;
			targetRotateX = normalizedY * -4.2 * tiltScale;
			targetShiftX = normalizedX * 0.9 * shiftScale;
			targetShiftY = normalizedY * 0.8 * shiftScale;
			targetSpotX = ratioX * 100;
			targetSpotY = ratioY * 100;
			requestRender();
		};

		const handlePointerLeave = () => {
			targetRotateX = 0;
			targetRotateY = 0;
			targetShiftX = 0;
			targetShiftY = 0;
			targetSpotX = 24;
			targetSpotY = 0;
			requestRender();
		};

		resetTiltState(card);
		card.addEventListener("pointermove", handlePointerMove);
		card.addEventListener("pointerleave", handlePointerLeave);
		card.addEventListener("mousemove", handlePointerMove);
		card.addEventListener("mouseleave", handlePointerLeave);
		requestRender();

		disposers.push(() => {
			if (frame) {
				window.cancelAnimationFrame(frame);
			}

			card.removeEventListener("pointermove", handlePointerMove);
			card.removeEventListener("pointerleave", handlePointerLeave);
			card.removeEventListener("mousemove", handlePointerMove);
			card.removeEventListener("mouseleave", handlePointerLeave);
			resetTiltState(card);
		});
	};

	// 兼顾从左到右阅读顺序与双列齐底收组的分组瀑布流规划（最多前瞻 8 张卡片）
	const planReadingGroup = (heights, start, bottoms, gap, width) => {
		const count = Math.min(8, heights.length - start);
		const columnCount = bottoms.length;
		if (count < columnCount) {
			const levels = bottoms.slice();
			return heights.slice(start, start + count).map((height) => {
				const column = levels.indexOf(Math.min(...levels));
				levels[column] += height + gap;
				return column;
			});
		}

		const tolerance = Math.max(gap, width / 8);
		const columns = [];
		let bestColumns = [];
		let bestScore = Number.POSITIVE_INFINITY;

		const compare = (levels, orderCost) => {
			const length = columns.length;
			// 接近齐底即可收组；打断从左到右的阅读有代价，小幅改善列高不值得换列
			const readingCost =
				orderCost + (Math.max(0, length - columnCount) * width) / 50;

			if (length >= columnCount) {
				const levelDiff = Math.max(...levels) - Math.min(...levels);
				const isAligned = levelDiff <= tolerance;
				// 未齐底时不在右列结束会造成下一排错位，已齐底成水平线时仅保留轻量收组权重
				const boundaryCost =
					columns[length - 1] !== columnCount - 1 &&
					start + length < heights.length
						? isAligned
							? gap
							: width / 4
						: 0;

				// 末尾不足一组的卡片计入高度评估，避免收组后拖出过长的单列尾巴
				const remaining = heights.length - start - length;
				let tailCost = 0;
				if (remaining > 0 && remaining < columnCount) {
					const tail = levels.slice();
					for (let i = 0; i < remaining; i += 1) {
						const column = tail.indexOf(Math.min(...tail));
						tail[column] += heights[start + length + i] + gap;
					}
					tailCost = Math.max(
						0,
						Math.max(...tail) - Math.min(...tail) - tolerance,
					);
				}

				const score =
					Math.max(0, levelDiff - tolerance) +
					readingCost +
					boundaryCost +
					tailCost;
				if (score < bestScore) {
					bestScore = score;
					bestColumns = columns.slice();
				}
			}

			if (length === count || readingCost >= bestScore) {
				return;
			}

			// 每组先从左到右各放一张，随后优先继续顺序阅读，再比较补较矮列的效果
			const preferred =
				length === 0 ? 0 : (columns[length - 1] + 1) % columnCount;
			const choices =
				length < columnCount
					? [length]
					: Array.from(
							{ length: columnCount },
							(_, step) => (preferred + step) % columnCount,
						);

			for (const column of choices) {
				const height = heights[start + length] + gap;
				columns.push(column);
				const cost = column !== preferred ? Math.min(width / 4, height / 2) : 0;
				const nextLevels = levels.slice();
				nextLevels[column] += height;
				compare(nextLevels, orderCost + cost);
				columns.pop();
			}
		};

		compare(bottoms, 0);
		return bestColumns;
	};

	const attachMasonryGrid = (grid, disposers) => {
		let layoutFrame = 0;
		let lastSignature = "";
		const singleColMedia = window.matchMedia(MASONRY_SINGLE_COLUMN_QUERY);

		const getCards = () =>
			Array.from(grid.children).filter(
				(node) =>
					node instanceof HTMLElement && node.classList.contains("post-card"),
			);

		const clearMasonryStyles = (cards) => {
			lastSignature = "";
			delete grid.dataset.masonryReady;
			grid.style.height = "";
			for (const card of cards) {
				card.style.width = "";
				card.style.left = "";
				card.style.top = "";
			}
		};

		const layoutGrid = () => {
			const cards = getCards();
			const regularCount = cards.filter(
				(card) => !card.classList.contains("post-card-featured"),
			).length;

			if (singleColMedia.matches || regularCount < 2) {
				clearMasonryStyles(cards);
				return;
			}

			const style = window.getComputedStyle(grid);
			const parsedColGap = Number.parseFloat(style.columnGap);
			const parsedRowGap = Number.parseFloat(style.rowGap);
			const gap = Number.isFinite(parsedColGap)
				? parsedColGap
				: Number.isFinite(parsedRowGap)
					? parsedRowGap
					: 16.8;
			const totalWidth = grid.clientWidth;
			const colWidth = (totalWidth - gap) / 2;
			if (totalWidth <= 0 || colWidth <= 0) {
				clearMasonryStyles(cards);
				return;
			}

			grid.dataset.masonryReady = "true";

			// 先批量设置列宽，再一次性读取 offsetHeight（不受 3D transform 倾斜影响，避免强制同步重排抖动）
			for (const card of cards) {
				const isFeatured = card.classList.contains("post-card-featured");
				card.style.width = `${isFeatured ? totalWidth : colWidth}px`;
			}

			const heights = cards.map((card) => card.offsetHeight);
			const nextSignature = `${totalWidth.toFixed(1)}|${gap.toFixed(1)}|${heights.join(",")}`;
			if (nextSignature === lastSignature) {
				return;
			}
			lastSignature = nextSignature;

			let bottoms = [0, 0];
			let index = 0;
			while (index < cards.length) {
				const currentCard = cards[index];
				if (currentCard.classList.contains("post-card-featured")) {
					const top = Math.max(bottoms[0], bottoms[1]);
					currentCard.style.left = "0px";
					currentCard.style.top = `${top}px`;
					const nextBottom = top + heights[index] + gap;
					bottoms = [nextBottom, nextBottom];
					index += 1;
					continue;
				}

				let segEnd = index;
				while (
					segEnd < cards.length &&
					!cards[segEnd].classList.contains("post-card-featured")
				) {
					segEnd += 1;
				}

				const segHeights = heights.slice(index, segEnd);
				let segOffset = 0;
				while (segOffset < segHeights.length) {
					const group = planReadingGroup(
						segHeights,
						segOffset,
						bottoms,
						gap,
						colWidth,
					);
					for (const column of group) {
						const card = cards[index + segOffset];
						card.style.left = `${column * (colWidth + gap)}px`;
						card.style.top = `${bottoms[column]}px`;
						bottoms[column] += segHeights[segOffset] + gap;
						segOffset += 1;
					}
				}
				index = segEnd;
			}

			const maxBottom = Math.max(bottoms[0], bottoms[1]);
			grid.style.height = `${Math.max(0, maxBottom - (cards.length > 0 ? gap : 0))}px`;
		};

		const scheduleLayout = () => {
			if (layoutFrame) {
				return;
			}
			layoutFrame = window.requestAnimationFrame(() => {
				layoutFrame = 0;
				layoutGrid();
			});
		};

		layoutGrid();

		let resizeObserver = null;
		if (typeof ResizeObserver !== "undefined") {
			resizeObserver = new ResizeObserver(scheduleLayout);
			resizeObserver.observe(grid);
			for (const card of getCards()) {
				resizeObserver.observe(card);
			}
		}

		grid.addEventListener("load", scheduleLayout, true);
		grid.addEventListener("error", scheduleLayout, true);
		singleColMedia.addEventListener("change", scheduleLayout);
		window.addEventListener("resize", scheduleLayout, { passive: true });
		if (document.fonts?.ready) {
			document.fonts.ready.then(scheduleLayout).catch(() => {});
		}

		disposers.push(() => {
			if (layoutFrame) {
				window.cancelAnimationFrame(layoutFrame);
				layoutFrame = 0;
			}
			if (resizeObserver) {
				resizeObserver.disconnect();
			}
			grid.removeEventListener("load", scheduleLayout, true);
			grid.removeEventListener("error", scheduleLayout, true);
			singleColMedia.removeEventListener("change", scheduleLayout);
			window.removeEventListener("resize", scheduleLayout);
			clearMasonryStyles(getCards());
		});
	};

	const initHomeMotion = () => {
		disposeHomeMotion();

		const disposers = [];
		const masonryGrids = document.querySelectorAll(MASONRY_GRID_SELECTOR);
		for (const grid of masonryGrids) {
			if (grid instanceof HTMLElement) {
				attachMasonryGrid(grid, disposers);
			}
		}

		if (!prefersReducedMotion()) {
			const hero = document.querySelector(HERO_SELECTOR);
			const tiltCards = document.querySelectorAll(TILT_SELECTOR);

			if (hero instanceof HTMLElement) {
				attachHeroDepth(hero, disposers);
			}

			for (const card of tiltCards) {
				if (card instanceof HTMLElement) {
					attachTiltCard(card, disposers);
				}
			}
		}

		disposeHomeMotion = () => {
			for (const dispose of disposers.splice(0)) {
				dispose();
			}
		};
	};

	document.addEventListener("astro:before-swap", () => disposeHomeMotion());
	document.addEventListener("astro:page-load", initHomeMotion);

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", initHomeMotion, { once: true });
	} else {
		initHomeMotion();
	}
})();
