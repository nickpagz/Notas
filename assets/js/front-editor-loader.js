/**
 * Notas Theme - Front-end editor loader
 *
 * Shows the Edit button and loads the block editor the first time it's
 * pressed, so pages stay light until you actually edit. Asks the server
 * which scripts and styles the editor needs (minus those already on the
 * page), loads them in order, then starts the editor (front-editor.js).
 *
 * @package Notas
 */

(function() {
	'use strict';

	if (!window.wp || !window.wp.apiFetch || !document.querySelector('.notas-reader')) {
		return;
	}

	const { __ } = window.wp.i18n;
	const root = document.documentElement;
	let loading = null;

	/* ---------- The Edit button ---------- */

	const bar = document.createElement('div');
	bar.className = 'notas-edit-bar notas-edit-bar--launcher';

	const button = document.createElement('button');
	button.type = 'button';
	button.className = 'components-button notas-edit-bar__button';
	button.setAttribute('aria-label', __('Edit note', 'notas'));
	button.title = __('Edit note', 'notas');
	button.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M14.5 5.5l4 4M4 20l1-5L15.5 4.5a1.4 1.4 0 0 1 2 0l2 2a1.4 1.4 0 0 1 0 2L9 19z"/></svg>';
	bar.appendChild(button);
	document.body.appendChild(bar);

	function update() {
		bar.hidden = !document.body.classList.contains('notas-can-edit') || root.classList.contains('notas-is-editing');
	}

	new MutationObserver(update).observe(document.body, { attributes: true, attributeFilter: ['class'] });
	new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ['class'] });
	update();

	/* ---------- Loading the editor ---------- */

	function runInline(code) {
		if (!code) {
			return;
		}
		const script = document.createElement('script');
		script.textContent = code;
		document.head.appendChild(script);
	}

	function loadScript(src) {
		return new Promise((resolve, reject) => {
			const script = document.createElement('script');
			script.src = src;
			script.async = false;
			script.onload = resolve;
			script.onerror = () => reject(new Error('Could not load ' + src));
			document.head.appendChild(script);
		});
	}

	// Handles WordPress has already printed: <script id="{handle}-js">, <link id="{handle}-css">
	function present(selector, suffix) {
		return Array.from(document.querySelectorAll(selector))
			.map(node => node.id)
			.filter(id => id.endsWith(suffix))
			.map(id => id.slice(0, -suffix.length));
	}

	async function loadEditor() {
		const manifest = await window.wp.apiFetch({
			path: '/notas/v1/editor-assets',
			method: 'POST',
			data: {
				scripts: present('script[id]', '-js'),
				styles: present('link[rel="stylesheet"][id]', '-css')
			}
		});

		manifest.styles.forEach(style => {
			if (style.href && !document.getElementById(style.handle + '-css')) {
				const link = document.createElement('link');
				link.rel = 'stylesheet';
				link.id = style.handle + '-css';
				link.href = style.href;
				document.head.appendChild(link);
			}
			if (style.after) {
				const inline = document.createElement('style');
				inline.textContent = style.after;
				document.head.appendChild(inline);
			}
		});

		if (manifest.templates) {
			const templates = document.createElement('div');
			templates.id = 'notas-media-templates';
			templates.hidden = true;
			templates.innerHTML = manifest.templates;
			document.body.appendChild(templates);
		}

		for (const entry of manifest.scripts) {
			if (entry.inline) {
				runInline(entry.inline);
				continue;
			}
			runInline(entry.before);
			if (entry.src) {
				await loadScript(entry.src);
			}
			runInline(entry.after);
		}

		if (!window.notasFrontEditorReady) {
			throw new Error('The editor did not start');
		}
		return window.notasFrontEditorReady;
	}

	// Load the editor once, then run action(app) with a busy state on the trigger
	async function withEditor(trigger, action) {
		if (!loading) {
			loading = loadEditor();
			loading.catch(() => {
				loading = null;
			});
		}

		trigger.classList.add('is-busy');
		trigger.setAttribute('aria-busy', 'true');
		try {
			await action(await loading);
		} catch (error) {
			console.error('Notas editor:', error);
			trigger.title = __('Couldn’t open the editor. Try again.', 'notas');
		} finally {
			trigger.classList.remove('is-busy');
			trigger.removeAttribute('aria-busy');
		}
	}

	button.addEventListener('click', () => withEditor(button, app => app.start()));

	/* ---------- New note, in the sidebar header ---------- */

	const settings = window.notasEditorLoader || {};
	const masthead = document.querySelector('.notas-masthead');

	if (settings.canCreate && masthead) {
		const compose = document.createElement('button');
		compose.type = 'button';
		compose.className = 'components-button notas-compose';
		compose.setAttribute('aria-label', __('New note', 'notas'));
		compose.title = __('New note', 'notas');
		compose.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M11 4.5H7A2.5 2.5 0 0 0 4.5 7v10A2.5 2.5 0 0 0 7 19.5h10a2.5 2.5 0 0 0 2.5-2.5v-4"/><path d="M17.6 3.9a1.5 1.5 0 0 1 2.1 2.1L12 13.7 9.5 14.5l.8-2.5z"/></svg>';
		masthead.appendChild(compose);

		compose.addEventListener('click', () => withEditor(compose, async app => {
			// Finish any note being edited first (it saves)
			if (window.notasEditor && window.notasEditor.isEditing()) {
				await window.notasEditor.finish();
			}
			app.startNew();
		}));
	}
})();
