/**
 * Notas Theme - Group Follow-ups Toggle (front end)
 *
 * Switches the note list between every note and notes grouped by
 * follow-ups, and remembers the choice. The head script in
 * inc/follow-ups.php has already applied the saved choice as a class on
 * <html>; search.js (window.notasNoteList) redraws the list.
 *
 * @package Notas
 */

(function() {
	'use strict';

	const KEY = 'notas-list-grouped';
	const root = document.documentElement;

	function apply(grouped) {
		root.classList.toggle('notas-list-grouped', grouped);
		document.querySelectorAll('.wp-block-notas-group-toggle__button').forEach(button => {
			button.setAttribute('aria-pressed', String(grouped));
		});
		if (window.notasNoteList && window.notasNoteList.setGrouped) {
			window.notasNoteList.setGrouped(grouped);
		}
	}

	document.addEventListener('click', event => {
		if (!event.target.closest('.wp-block-notas-group-toggle__button')) {
			return;
		}
		const grouped = !root.classList.contains('notas-list-grouped');
		apply(grouped);
		try {
			localStorage.setItem(KEY, grouped ? '1' : '0');
		} catch (error) {
			// Private browsing: it still switches for this page
		}
	});

	// Keep other open tabs in step
	window.addEventListener('storage', event => {
		if (event.key === KEY) {
			apply(event.newValue === '1');
		}
	});

	document.querySelectorAll('.wp-block-notas-group-toggle__button').forEach(button => {
		button.setAttribute('aria-pressed', String(root.classList.contains('notas-list-grouped')));
	});
})();
