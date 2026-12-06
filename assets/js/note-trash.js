/**
 * Notas Theme - Move to Trash from the note list
 *
 * Each row the user may delete has a trash button (see notas_get_note_list()).
 * Pressing it moves the note to the Trash straight away and shows a message
 * with Undo, rather than asking first. If the note was open in the reader,
 * the next note in the list takes its place.
 *
 * @package Notas
 */

(function() {
	'use strict';

	const list = document.getElementById('notas-posts-container');

	if (!window.wp || !window.wp.apiFetch || !list) {
		return;
	}

	const { __, sprintf } = window.wp.i18n;
	const mobile = window.matchMedia('(max-width: 781px)');
	let toast = null;
	let toastTimer = null;

	function currentId() {
		const match = document.body.className.match(/(?:^|\s)current-post-(\d+)/);
		return match ? match[1] : null;
	}

	function homeUrl() {
		const link = document.querySelector('.wp-block-site-title a');
		return link ? link.href : '/';
	}

	// The note to open instead: the one below, or above when it was the last.
	// Follow-ups tucked away in the grouped list are skipped.
	function neighbour(item) {
		const items = Array.from(list.querySelectorAll('.note-list-item'))
			.filter(row => row === item || !row.closest('.notas-follow-ups[hidden]'));
		const index = items.indexOf(item);
		return items[index + 1] || items[index - 1] || null;
	}

	function removeItem(item) {
		const group = item.closest('.notas-group');
		item.remove();
		if (group && !group.querySelector('.note-list-item')) {
			group.remove();
		}
		if (window.notasNoteList) {
			window.notasNoteList.removed();
		}
	}

	/* ---------- Message with Undo ---------- */

	function showToast(message, onUndo) {
		if (!toast) {
			toast = document.createElement('div');
			toast.className = 'notas-toast';
			toast.setAttribute('role', 'status');
			toast.innerHTML = '<span class="notas-toast__text"></span><button type="button" class="notas-toast__undo"></button>';
			toast.querySelector('.notas-toast__undo').textContent = __('Undo', 'notas');
			document.body.appendChild(toast);
		}

		const undo = toast.querySelector('.notas-toast__undo');
		toast.querySelector('.notas-toast__text').textContent = message;
		undo.hidden = !onUndo;
		undo.onclick = onUndo ? () => {
			hideToast();
			onUndo();
		} : null;

		toast.classList.add('is-visible');
		clearTimeout(toastTimer);
		toastTimer = setTimeout(hideToast, onUndo ? 8000 : 5000);
	}

	function hideToast() {
		clearTimeout(toastTimer);
		if (toast) {
			toast.classList.remove('is-visible');
		}
	}

	/* ---------- Trash and Undo ---------- */

	function row(id) {
		return id ? list.querySelector('.note-list-item[data-post-id="' + id + '"]') : null;
	}

	async function trash(item, button) {
		const id = item.dataset.postId;
		const titleNode = item.querySelector('.note-list-item__title');
		const title = titleNode ? titleNode.textContent : '';
		const showing = currentId() === id;
		const hadFocus = document.activeElement === button;

		// Decide what comes next now: closing the editor refreshes the list,
		// which replaces these rows while the note is being trashed
		const next = neighbour(item);
		const nextId = next ? next.dataset.postId : null;
		const nextLink = next ? next.querySelector('a') : null;
		const nextHref = nextLink ? nextLink.href : null;

		button.disabled = true;
		item.classList.add('is-trashing');

		// Stop editing it first; its unsaved changes go to the Trash with it
		let wasEditing = false;
		if (showing && window.notasEditor && window.notasEditor.isEditing()) {
			wasEditing = true;
			await window.notasEditor.finish({ reload: false, discard: true });
		}

		try {
			await window.wp.apiFetch({ path: '/wp/v2/posts/' + id, method: 'DELETE' });
		} catch (error) {
			const current = row(id);
			if (current) {
				current.classList.remove('is-trashing');
				const retry = current.querySelector('.note-list-item__trash');
				if (retry) {
					retry.disabled = false;
				}
			}
			showToast(error.message || __('Couldn’t move the note to the Trash.', 'notas'));
			return;
		}

		const trashed = row(id);
		if (trashed) {
			removeItem(trashed);
		}

		if (hadFocus) {
			const focusLink = row(nextId) ? row(nextId).querySelector('a') : null;
			const search = document.querySelector('.notas-search input');
			(focusLink || search || document.body).focus({ preventScroll: true });
		}

		/* translators: %s: note title */
		showToast(sprintf(__('“%s” moved to the Trash.', 'notas'), title), () => restore(id, showing));

		// Phones are showing the list, so stay on it
		if (showing && window.notasNavigation) {
			await window.notasNavigation.load(nextHref && !mobile.matches ? nextHref : homeUrl());
		}

		// Closing the editor started a list refresh that may still include the note
		if (wasEditing && window.notasNoteList) {
			window.notasNoteList.refresh();
		}
	}

	async function restore(id, wasShowing) {
		try {
			const note = await window.wp.apiFetch({ path: '/notas/v1/notes/' + id + '/restore', method: 'POST' });
			if (wasShowing && !mobile.matches && window.notasNavigation) {
				await window.notasNavigation.load(note.link);
			}
			if (window.notasNoteList) {
				window.notasNoteList.refresh();
			}
		} catch (error) {
			showToast(error.message || __('The note couldn’t be restored. It’s still in the Trash.', 'notas'));
		}
	}

	list.addEventListener('click', event => {
		const button = event.target.closest('.note-list-item__trash');
		const item = button && button.closest('.note-list-item');
		if (item && !button.disabled) {
			trash(item, button);
		}
	});
})();
