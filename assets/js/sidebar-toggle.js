/**
 * Notas Theme - Collapsible Sidebar
 *
 * Adds a button that hides and shows the note list on wider screens,
 * remembered between visits. Option-Command-S toggles it, as in Notes.
 * The state lives on <html> because AJAX navigation replaces body classes.
 *
 * @package Notas
 */

(function() {
	'use strict';

	const sidebar = document.querySelector('.notas-sidebar');
	const shell = document.querySelector('.notas-shell');

	if (!sidebar || !shell) {
		return;
	}

	const root = document.documentElement;
	const storageKey = 'notas-sidebar-collapsed';
	const labels = window.notasSidebar || { hide: 'Hide sidebar', show: 'Show sidebar' };

	if (!sidebar.id) {
		sidebar.id = 'notas-sidebar';
	}

	const button = document.createElement('button');
	button.type = 'button';
	button.className = 'notas-sidebar-toggle';
	button.setAttribute('aria-controls', sidebar.id);
	button.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M9.5 4.5v15"/></svg>';
	shell.after(button);

	function isCollapsed() {
		return root.classList.contains('notas-sidebar-collapsed');
	}

	function render() {
		const collapsed = isCollapsed();
		button.setAttribute('aria-expanded', String(!collapsed));
		button.setAttribute('aria-label', collapsed ? labels.show : labels.hide);
		button.title = (collapsed ? labels.show : labels.hide) + ' (⌥⌘S)';
		sidebar.inert = collapsed;
	}

	function toggle() {
		const collapsed = !isCollapsed();
		root.classList.toggle('notas-sidebar-collapsed', collapsed);
		try {
			localStorage.setItem(storageKey, collapsed ? '1' : '0');
		} catch (e) {
			// Storage can be unavailable (private mode); the toggle still works for this visit.
		}
		render();
	}

	button.addEventListener('click', toggle);

	document.addEventListener('keydown', function(e) {
		if (e.code === 'KeyS' && e.altKey && (e.metaKey || e.ctrlKey) && !e.shiftKey) {
			e.preventDefault();
			toggle();
		}
	});

	render();
})();
