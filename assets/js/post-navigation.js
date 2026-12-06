/**
 * Notas Theme - AJAX Post Navigation
 *
 * Handles loading posts without full page refresh. Each note is fetched as
 * its normal page and the reader column is swapped in, so the block templates
 * stay the single source of truth for how a note looks.
 *
 * @package Notas
 */

(function() {
	'use strict';

	const sidebar = document.querySelector('.notas-sidebar');
	const reader = document.querySelector('.notas-reader');

	if (!sidebar || !reader || !window.fetch || !window.DOMParser) {
		return;
	}

	const mobile = window.matchMedia('(max-width: 781px)');
	const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
	let controller = null;

	/**
	 * Compare two URLs by path and query, ignoring hash and trailing slash
	 */
	function isSameUrl(a, b) {
		const urlA = new URL(a, window.location.href);
		const urlB = new URL(b, window.location.href);
		const path = url => url.pathname.replace(/\/+$/, '') + url.search;
		return urlA.origin === urlB.origin && path(urlA) === path(urlB);
	}

	/**
	 * Update the current post highlight in the sidebar, by URL or by post ID
	 */
	function updateSidebarHighlight(url, postId) {
		sidebar.querySelectorAll('.note-list-item').forEach(item => {
			const link = item.querySelector('a');
			const isCurrent = postId ?
				item.dataset.postId === String(postId) :
				Boolean(url && link && isSameUrl(link.href, url));
			item.classList.toggle('is-current-post', isCurrent);
			if (link) {
				if (isCurrent) {
					link.setAttribute('aria-current', 'page');
				} else {
					link.removeAttribute('aria-current');
				}
			}
		});

		// A follow-up in the grouped list: open its group
		if (window.notasNoteList && window.notasNoteList.revealCurrent) {
			window.notasNoteList.revealCurrent();
		}
	}

	/**
	 * Scroll the list just enough to show the current note, clear of the
	 * sticky date band. Only vertically: scrollIntoView() would also nudge
	 * the list sideways where scrollbars take up room.
	 */
	function revealCurrentItem() {
		const item = sidebar.querySelector('.note-list-item.is-current-post');
		if (!item) {
			return;
		}
		const box = item.getBoundingClientRect();
		const view = sidebar.getBoundingClientRect();
		const top = view.top + 40;
		const bottom = view.bottom - 8;
		if (box.top < top) {
			sidebar.scrollTop -= top - box.top;
		} else if (box.bottom > bottom) {
			sidebar.scrollTop += box.bottom - bottom;
		}
	}

	/**
	 * The note in the reader, from the body class set in functions.php
	 */
	function getCurrentPostId() {
		const match = document.body.className.match(/(?:^|\s)current-post-(\d+)/);
		return match ? match[1] : null;
	}

	/**
	 * Bring over styles the fetched page needs: block stylesheets that load
	 * per block, and the generated layout/support CSS for its blocks.
	 */
	function syncStyles(doc) {
		// Keep WordPress's cascade order: block styles before global styles,
		// and each updated style right after the one it extends.
		const globalStyles = document.getElementById('global-styles-inline-css');

		doc.querySelectorAll('link[rel="stylesheet"][id], style[id]').forEach(node => {
			const existing = document.getElementById(node.id);

			if (!existing) {
				const copy = node.cloneNode(true);
				if (globalStyles && /^wp-block-/.test(node.id)) {
					globalStyles.before(copy);
				} else {
					document.head.appendChild(copy);
				}
				return;
			}

			if (node.tagName === 'STYLE' && existing.textContent !== node.textContent) {
				const mirrorId = node.id + '-notas';
				let mirror = document.getElementById(mirrorId);
				if (!mirror) {
					mirror = document.createElement('style');
					mirror.id = mirrorId;
					existing.after(mirror);
				}
				mirror.textContent = node.textContent;
			}
		});
	}

	/**
	 * Load a note's page and swap its reader column in
	 */
	async function loadPost(postUrl, { push = true } = {}) {
		// Save and close the front-end editor first; stay put if saving fails
		if (window.notasEditor && window.notasEditor.isEditing()) {
			try {
				await window.notasEditor.finish({ reload: false });
			} catch (error) {
				return;
			}
		}

		if (controller) {
			controller.abort();
		}
		controller = new AbortController();

		reader.classList.add('is-loading');
		reader.setAttribute('aria-busy', 'true');
		updateSidebarHighlight(postUrl);

		try {
			const response = await fetch(postUrl, {
				credentials: 'same-origin',
				signal: controller.signal
			});

			if (!response.ok) {
				throw new Error('Failed to load post');
			}

			const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
			const nextReader = doc.querySelector('.notas-reader');

			if (!nextReader) {
				throw new Error('Post not found');
			}

			syncStyles(doc);
			reader.innerHTML = nextReader.innerHTML;
			document.title = doc.title;
			document.body.className = doc.body.className;

			if (push) {
				history.pushState({ notas: true }, '', response.url || postUrl);
			}

			reader.scrollTop = 0;
			updateSidebarHighlight(window.location.href, getCurrentPostId());
			updateMenuCurrent();

			// Keep the note in view in the list, e.g. after Previous/Next.
			// Phones show one pane at a time, so leave the list alone there.
			if (!mobile.matches) {
				revealCurrentItem();
			}

			if (!reduceMotion.matches) {
				reader.classList.remove('is-entering');
				void reader.offsetWidth;
				reader.classList.add('is-entering');
			}

			// On phones the list slides away, so move focus to the note
			if (mobile.matches && !document.body.classList.contains('home')) {
				const heading = reader.querySelector('h1');
				if (heading) {
					heading.setAttribute('tabindex', '-1');
					heading.focus({ preventScroll: true });
				}
			}
		} catch (error) {
			if (error.name === 'AbortError') {
				return;
			}
			console.error('Error loading post:', error);

			// Fallback to normal navigation
			window.location.href = postUrl;
			return;
		}

		reader.classList.remove('is-loading');
		reader.removeAttribute('aria-busy');
	}

	/**
	 * Handle clicks on post links in sidebar
	 */
	function handlePostLinkClick(event) {
		const postLink = event.target.closest('.note-list-item a');

		// Let modified clicks open a new tab as usual
		if (!postLink || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return;
		}

		event.preventDefault();

		if (isSameUrl(postLink.href, window.location.href)) {
			document.body.classList.add('single');
			return;
		}

		loadPost(postLink.href);
	}

	/**
	 * Pages and links in the sidebar menu open in the reading pane too
	 */
	function handleMenuLinkClick(event) {
		const link = event.target.closest('.notas-menu a[href]');

		if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return;
		}

		// Leave other sites, new tabs, downloads and the dashboard alone
		const url = new URL(link.href, window.location.href);
		if (url.origin !== window.location.origin || link.target === '_blank' || link.hasAttribute('download') || /\/wp-(admin|login)/.test(url.pathname)) {
			return;
		}

		event.preventDefault();

		// The block repeats its class on the inner list, so look from the nav
		const close = link.closest('nav.notas-menu').querySelector('.wp-block-navigation__responsive-container-close');
		if (close) {
			close.click();
		}

		if (!isSameUrl(link.href, window.location.href)) {
			loadPost(link.href);
		}
	}

	// Mark the menu link for the page in the reader
	function updateMenuCurrent() {
		document.querySelectorAll('.notas-menu a[href]').forEach(link => {
			if (isSameUrl(link.href, window.location.href)) {
				link.setAttribute('aria-current', 'page');
			} else {
				link.removeAttribute('aria-current');
			}
		});
	}

	/**
	 * Start the menu panel at the menu row, with its close button exactly over
	 * the open button. Where that is depends on the title and tagline, so
	 * measure it each time the menu opens.
	 */
	function setupMenuClose() {
		const nav = sidebar.querySelector('nav.notas-menu');
		const open = nav && nav.querySelector('.wp-block-navigation__responsive-container-open');
		const panel = nav && nav.querySelector('.wp-block-navigation__responsive-container');

		if (!open || !panel) {
			return;
		}

		function align() {
			if (!panel.classList.contains('is-menu-open')) {
				return;
			}
			const button = open.getBoundingClientRect();
			panel.style.setProperty('--notas-menu-top', button.top + 'px');
			panel.style.setProperty('--notas-menu-button-left', (button.left - panel.offsetLeft) + 'px');
		}

		// Runs before the opened panel is painted
		new MutationObserver(align).observe(panel, { attributes: true, attributeFilter: ['class'] });
		window.addEventListener('resize', align);
	}

	/**
	 * Previous and Next under the note, and its follow-up links, load in place too
	 */
	function handleAdjacentLinkClick(event) {
		const link = event.target.closest('.notas-adjacent a[href], .wp-block-notas-follow-ups a[href]');

		if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return;
		}

		event.preventDefault();
		loadPost(link.href);
	}

	/**
	 * Handle clicks on mobile back link
	 */
	function handleBackLinkClick(event) {
		const backLink = event.target.closest('.mobile-back-link a');

		if (!backLink) {
			return;
		}

		event.preventDefault();

		// Return focus to the note we came from, then slide back to the list
		// straight away; the home page loads behind it
		const current = sidebar.querySelector('.note-list-item.is-current-post a');
		if (current) {
			current.focus({ preventScroll: true });
		}

		document.body.classList.remove('single', 'page', 'archive', 'search', 'error404');
		document.body.classList.add('home');
		loadPost(backLink.href);
	}

	/**
	 * Handle browser back/forward buttons
	 */
	function handlePopState(event) {
		if (event.state && event.state.notas) {
			loadPost(window.location.href, { push: false });
		}
	}

	/**
	 * Initialize
	 */
	function init() {
		sidebar.addEventListener('click', handlePostLinkClick);
		sidebar.addEventListener('click', handleMenuLinkClick);
		setupMenuClose();
		reader.addEventListener('click', handleBackLinkClick);
		reader.addEventListener('click', handleAdjacentLinkClick);
		reader.addEventListener('animationend', event => {
			// The note's entrance animation has finished
			if (event.animationName === 'notas-enter') {
				reader.classList.remove('is-entering');
			}
		});
		window.addEventListener('popstate', handlePopState);

		history.replaceState({ notas: true }, '', window.location.href);

		// Lets the front-end editor show the saved note when you press Done
		window.notasNavigation = { load: loadPost };
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}

})();
