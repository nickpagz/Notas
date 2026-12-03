/**
 * Notas Theme - Dark Mode Toggle (front end)
 *
 * Switches between the light and dark colours and remembers the choice.
 * The head script in inc/color-scheme.php has already applied the saved
 * choice (or the site's own scheme) as a class on <html>.
 *
 * @package Notas
 */

(function() {
	'use strict';

	const KEY = 'notas-color-scheme';
	const root = document.documentElement;

	function current() {
		return root.classList.contains('notas-scheme-dark') ? 'dark' : 'light';
	}

	function apply(scheme) {
		root.classList.remove('notas-scheme-light', 'notas-scheme-dark');
		root.classList.add('notas-scheme-' + scheme);
		document.querySelectorAll('.wp-block-notas-color-scheme-toggle__button').forEach(button => {
			button.setAttribute('aria-pressed', String(scheme === 'dark'));
		});
	}

	document.addEventListener('click', event => {
		if (!event.target.closest('.wp-block-notas-color-scheme-toggle__button')) {
			return;
		}
		const next = current() === 'dark' ? 'light' : 'dark';
		apply(next);
		try {
			localStorage.setItem(KEY, next);
		} catch (error) {
			// Private browsing: it still switches for this page
		}
	});

	// Keep other open tabs in step
	window.addEventListener('storage', event => {
		if (event.key === KEY) {
			apply(event.newValue === 'dark' || event.newValue === 'light' ? event.newValue : root.dataset.notasSchemeDefault || 'light');
		}
	});

	apply(current());
})();
