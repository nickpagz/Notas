/**
 * Notas Theme - Tick checklist items on the front end
 *
 * Only loaded for logged-in users. Checkboxes the user may change carry
 * data-post-id and data-uid (see blocks/checklist-item/render.php). Listens
 * on the document, so checklists swapped in by AJAX navigation work too.
 *
 * @package Notas
 */

(function() {
	'use strict';

	if (!window.wp || !window.wp.apiFetch) {
		return;
	}

	const { __ } = window.wp.i18n;

	// One request at a time per item, so the last tick is the one that sticks
	const queues = new Map();

	function save(box) {
		const item = box.closest('.wp-block-notas-checklist-item');
		const checked = box.checked;
		const key = box.dataset.postId + ':' + box.dataset.uid;

		item.classList.toggle('is-checked', checked);
		item.classList.remove('has-error');
		item.classList.add('is-saving');
		box.removeAttribute('title');

		const previous = queues.get(key) || Promise.resolve();
		const request = previous
			.catch(() => {})
			.then(() => window.wp.apiFetch({
				path: '/notas/v1/checklist/' + box.dataset.postId + '/' + box.dataset.uid,
				method: 'POST',
				data: { checked }
			}))
			.catch(error => {
				// Only undo if nothing newer has been ticked since
				if (queues.get(key) === request && box.checked === checked) {
					box.checked = !checked;
					item.classList.toggle('is-checked', !checked);
				}
				item.classList.add('has-error');
				box.title = (error && error.message) || __('Couldn’t save that tick. Try again.', 'notas');
			})
			.finally(() => {
				if (queues.get(key) === request) {
					queues.delete(key);
					item.classList.remove('is-saving');
				}
			});

		queues.set(key, request);
	}

	document.addEventListener('change', function(event) {
		const box = event.target;
		if (box.matches && box.matches('.wp-block-notas-checklist-item__box[data-uid]')) {
			save(box);
		}
	});
})();
