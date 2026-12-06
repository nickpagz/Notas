/**
 * Notas Theme AJAX Search with Infinite Scroll
 *
 * Handles real-time search of posts without page refresh
 * Implements infinite scroll for both all posts and search results
 */

(function() {
	'use strict';

	let searchTimeout = null;
	let currentOffset = 0;
	let currentQuery = '';
	let isLoading = false;
	let hasMore = true;
	let requestId = 0;
	// Grouped by follow-ups (see inc/follow-ups.php); searches are never grouped
	let grouped = false;
	let canGroup = false;
	const expandedGroups = new Set();

	// The core Search block in the sidebar part; its form still works without JS.
	const searchInput = document.querySelector('.notas-search input[type="search"]');
	const searchForm = searchInput ? searchInput.form : null;
	const postsContainer = document.getElementById('notas-posts-container');
	const loadingIndicator = document.getElementById('notas-loading-indicator');
	const endMessage = document.getElementById('notas-end-message');

	if (!searchInput || !postsContainer || !window.notasSearch) {
		return;
	}

	// Handle search input with debouncing
	searchInput.addEventListener('input', function(e) {
		const searchQuery = e.target.value.trim();

		if (searchTimeout) {
			clearTimeout(searchTimeout);
		}

		searchTimeout = setTimeout(function() {
			resetAndSearch(searchQuery);
		}, 250);
	});

	// Search in place instead of loading the search results page
	if (searchForm) {
		searchForm.addEventListener('submit', function(e) {
			e.preventDefault();
			clearTimeout(searchTimeout);
			resetAndSearch(searchInput.value.trim());
		});
	}

	// The list filters as you type, so the icon button just opens the field.
	// It stays out of the tab order; the field itself is still reachable.
	const searchButton = searchForm ? searchForm.querySelector('.wp-block-search__button') : null;
	if (searchButton) {
		searchButton.tabIndex = -1;
		searchButton.addEventListener('click', function(e) {
			e.preventDefault();
			searchInput.focus();
		});
	}

	// ESC clears the search, then closes the field
	searchInput.addEventListener('keydown', function(e) {
		if (e.key !== 'Escape') {
			return;
		}
		e.preventDefault();
		if (searchInput.value) {
			searchInput.value = '';
			resetAndSearch('');
		} else {
			searchInput.blur();
		}
	});

	// "/" jumps to search, as in most list apps
	document.addEventListener('keydown', function(e) {
		if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) {
			return;
		}
		const target = e.target;
		if (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) {
			return;
		}
		e.preventDefault();
		searchInput.focus();
		searchInput.select();
	});

	function setVisible(element, visible) {
		if (element) {
			element.classList.toggle('is-visible', visible);
		}
	}

	/**
	 * Reset state and perform new search
	 */
	function resetAndSearch(query) {
		currentQuery = query;
		currentOffset = 0;
		hasMore = true;
		isLoading = false;
		setVisible(endMessage, false);
		performSearch(false);
	}

	/**
	 * Append a page of results, folding a repeated date group into the last one
	 */
	function appendGroups(html) {
		const temp = document.createElement('div');
		temp.innerHTML = html;

		const lastGroup = postsContainer.querySelector('.notas-group:last-of-type');
		const firstNew = temp.querySelector('.notas-group');

		if (lastGroup && firstNew) {
			const lastLabel = lastGroup.querySelector('.notas-group__label');
			const newLabel = firstNew.querySelector('.notas-group__label');
			if (lastLabel && newLabel && lastLabel.textContent === newLabel.textContent) {
				const list = lastGroup.querySelector('.notas-group__list');
				// Rows, and in the grouped list each group's follow-ups
				firstNew.querySelectorAll('.notas-group__list > li').forEach(item => list.appendChild(item));
				firstNew.remove();
			}
		}

		while (temp.firstChild) {
			postsContainer.appendChild(temp.firstChild);
		}
	}

	/**
	 * Perform AJAX search
	 */
	function performSearch(append = false) {
		if (isLoading || !hasMore) {
			return;
		}

		isLoading = true;
		const thisRequest = ++requestId;

		if (append) {
			setVisible(loadingIndicator, true);
		} else {
			postsContainer.classList.add('is-loading');
			postsContainer.setAttribute('aria-busy', 'true');
		}

		const formData = new FormData();
		formData.append('action', 'notas_search_posts');
		formData.append('search', currentQuery);
		formData.append('current_post_id', getCurrentPostId());
		formData.append('offset', currentOffset);
		formData.append('per_page', 30);
		if (isGroupedView()) {
			formData.append('grouped', '1');
		}

		fetch(window.notasSearch.ajaxUrl, {
			method: 'POST',
			credentials: 'same-origin',
			body: formData
		})
		.then(response => response.json())
		.then(data => {
			// A newer search started while this one was in flight
			if (thisRequest !== requestId) {
				return;
			}

			if (data.success) {
				if (append) {
					appendGroups(data.data.html);
				} else {
					postsContainer.innerHTML = data.data.html;
					postsContainer.classList.toggle('is-grouped', isGroupedView());
				}
				restoreExpanded();

				currentOffset = data.data.loaded;
				hasMore = data.data.has_more;

				// Only say "that's every note" when there was a list to scroll through
				setVisible(endMessage, !hasMore && currentOffset > 30);
			} else {
				console.error('Search error:', data.data);
			}
		})
		.catch(error => {
			console.error('AJAX error:', error);
		})
		.finally(() => {
			if (thisRequest !== requestId) {
				return;
			}
			isLoading = false;
			postsContainer.classList.remove('is-loading');
			postsContainer.removeAttribute('aria-busy');
			setVisible(loadingIndicator, false);
		});
	}

	/**
	 * Setup intersection observer for infinite scroll
	 */
	function setupInfiniteScroll() {
		const sentinel = document.createElement('div');
		sentinel.id = 'notas-scroll-sentinel';
		sentinel.style.height = '1px';
		postsContainer.after(sentinel);

		// The sidebar column is the scrolling container
		const scrollContainer = postsContainer.closest('.notas-sidebar');
		if (!scrollContainer) {
			return;
		}

		const observer = new IntersectionObserver(function(entries) {
			entries.forEach(entry => {
				if (entry.isIntersecting && !isLoading && hasMore) {
					performSearch(true);
				}
			});
		}, {
			root: scrollContainer,
			rootMargin: '200px',
			threshold: 0
		});

		observer.observe(sentinel);
	}

	/* ---------- Grouped by follow-ups ---------- */

	function isGroupedView() {
		return grouped && currentQuery === '';
	}

	// Show or hide a parent's follow-ups
	function setExpanded(parentId, open) {
		const followUps = document.getElementById('notas-follow-ups-' + parentId);
		const toggle = postsContainer.querySelector('.note-list-item[data-post-id="' + parentId + '"] > .note-list-item__toggle');
		if (!followUps || !toggle) {
			return;
		}
		followUps.hidden = !open;
		toggle.setAttribute('aria-expanded', String(open));
		if (open) {
			expandedGroups.add(String(parentId));
		} else {
			expandedGroups.delete(String(parentId));
		}
	}

	// Open the groups the visitor had open, and the one holding the open note
	function restoreExpanded() {
		expandedGroups.forEach(id => setExpanded(id, true));
		revealCurrent();
	}

	function revealCurrent() {
		const current = postsContainer.querySelector('.notas-follow-ups .note-list-item.is-current-post');
		const followUps = current && current.closest('.notas-follow-ups');
		if (followUps && followUps.hidden) {
			setExpanded(followUps.id.replace('notas-follow-ups-', ''), true);
		}
	}

	postsContainer.addEventListener('click', function(e) {
		const toggle = e.target.closest('.note-list-item__toggle');
		if (!toggle) {
			return;
		}
		const item = toggle.closest('.note-list-item');
		setExpanded(item.dataset.postId, toggle.getAttribute('aria-expanded') !== 'true');
	});

	/**
	 * Get current post ID from body class
	 */
	function getCurrentPostId() {
		const match = document.body.className.match(/(?:^|\s)current-post-(\d+)/);
		return match ? match[1] : 0;
	}

	// The first page is rendered on the server; only fetch if it wasn't.
	// With follow-ups on the site it's there twice, flat and grouped, and the
	// head script's class says which one shows; keep that one.
	const views = postsContainer.querySelectorAll(':scope > .notas-list-view');
	if (views.length) {
		canGroup = true;
		grouped = document.documentElement.classList.contains('notas-list-grouped');
		const view = postsContainer.querySelector(':scope > .notas-list-view[data-view="' + (grouped ? 'grouped' : 'flat') + '"]');
		currentOffset = parseInt(view.dataset.loaded, 10) || 0;
		hasMore = view.dataset.hasMore === 'true';
		postsContainer.replaceChildren(...view.childNodes);
		postsContainer.classList.toggle('is-grouped', grouped);
		restoreExpanded();
	} else if (postsContainer.dataset.loaded) {
		currentOffset = parseInt(postsContainer.dataset.loaded, 10) || 0;
		hasMore = postsContainer.dataset.hasMore === 'true';
	} else {
		resetAndSearch('');
	}

	setupInfiniteScroll();

	// Lets the front-end editor refresh the list after a note changes
	window.notasNoteList = {
		refresh: () => resetAndSearch(currentQuery),
		// A row was taken out (moved to the Trash), so the next page starts one earlier.
		// Grouped, its follow-ups may need to move, so redraw.
		removed: () => {
			if (isGroupedView()) {
				resetAndSearch(currentQuery);
				return;
			}
			currentOffset = Math.max(0, currentOffset - 1);
		},
		// The Group Follow-ups Toggle block
		setGrouped: value => {
			if (!canGroup || grouped === value) {
				return;
			}
			grouped = value;
			if (currentQuery === '') {
				resetAndSearch('');
			}
		},
		// After AJAX navigation, open the group holding the note now in the reader
		revealCurrent
	};
})();
